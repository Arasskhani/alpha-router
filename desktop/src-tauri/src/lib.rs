mod bridge;
mod config;

use config::{load_config, save_config, AppConfig};
use serde::Deserialize;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{Manager, PhysicalSize, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::DialogExt;

static FORCE_SETUP: AtomicBool = AtomicBool::new(false);

fn local_app_url() -> Result<Url, String> {
    Url::parse("http://tauri.localhost/").map_err(|e| e.to_string())
}

const WINDOW_LABEL: &str = "main";

fn primary_window(app: &tauri::AppHandle) -> Option<tauri::WebviewWindow> {
    app.get_webview_window(WINDOW_LABEL)
        .or_else(|| app.get_webview_window("onboarding"))
}

#[tauri::command]
fn consume_setup_request() -> bool {
    FORCE_SETUP.swap(false, Ordering::SeqCst)
}

fn replace_location(win: &tauri::WebviewWindow, url: &str) -> Result<(), String> {
    let js = format!(
        "window.location.replace({});",
        serde_json::to_string(url).map_err(|e| e.to_string())?
    );
    win.eval(js).map_err(|e| e.to_string())
}

#[tauri::command]
fn show_setup(app: tauri::AppHandle) -> Result<(), String> {
    FORCE_SETUP.store(true, Ordering::SeqCst);
    let win = primary_window(&app).ok_or_else(|| "No window".to_string())?;
    replace_location(&win, local_app_url()?.as_str())?;
    let _ = win.show();
    let _ = win.set_focus();
    Ok(())
}

#[tauri::command]
async fn pick_workspace_folder(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let folder = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_title("Folder for saved code")
            .blocking_pick_folder()
    })
    .await
    .map_err(|e| e.to_string())?;
    Ok(folder.map(|path| match path {
        tauri_plugin_dialog::FilePath::Path(p) => p.display().to_string(),
        tauri_plugin_dialog::FilePath::Url(url) => url.to_string(),
    }))
}

#[tauri::command]
fn get_config() -> AppConfig {
    load_config()
}

#[tauri::command]
fn persist_config(server_base_url: String, workspace_path: Option<String>) -> Result<(), String> {
    let mut cfg = load_config();
    cfg.server_base_url = Some(server_base_url.trim_end_matches('/').to_string());
    if let Some(ws) = workspace_path {
        cfg.workspace_path = Some(ws);
    }
    save_config(&cfg)
}

#[tauri::command]
async fn health_check(base_url: String) -> Result<bool, String> {
    let url = format!("{}/health", base_url.trim_end_matches('/'));
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(4))
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client.get(url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Ok(false);
    }
    let body: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    Ok(body.get("status").and_then(|v| v.as_str()) == Some("ok"))
}

#[tauri::command]
async fn navigate_app(app: tauri::AppHandle, url: String) -> Result<(), String> {
    let parsed = Url::parse(&url).map_err(|e: url::ParseError| e.to_string())?;
    if let Some(win) = primary_window(&app) {
        // WebView2 stays blank if this window is moved with the native Navigate
        // API from the local installer page onto the server. A normal location
        // change loads the page.
        replace_location(&win, parsed.as_str())?;
        let _ = win.set_title("Alpharouter");
        let _ = win.set_size(PhysicalSize::new(1100u32, 760u32));
        let _ = win.center();
        let _ = win.show();
        let _ = win.set_focus();
        return Ok(());
    }
    WebviewWindowBuilder::new(&app, WINDOW_LABEL, WebviewUrl::External(parsed))
        .title("Alpharouter")
        .inner_size(1100.0, 760.0)
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn open_main_window(app: tauri::AppHandle, url: String) -> Result<(), String> {
    navigate_app(app, url).await
}

#[tauri::command]
async fn open_dot_window(app: tauri::AppHandle) -> Result<(), String> {
    let cfg = load_config();
    let base = cfg.server_base_url.ok_or_else(|| "Set server URL first".to_string())?;
    let url = format!("{base}/app/chat?desktop=1");
    if app.get_webview_window("dot").is_none() {
        WebviewWindowBuilder::new(&app, "dot", WebviewUrl::External(url.parse().map_err(|e: url::ParseError| e.to_string())?))
            .title("Alpharouter Dot")
            .inner_size(420.0, 720.0)
            .always_on_top(true)
            .build()
            .map_err(|e| e.to_string())?;
    } else if let Some(win) = app.get_webview_window("dot") {
        let _ = win.show();
        let _ = win.set_focus();
    }
    Ok(())
}

#[derive(Deserialize)]
struct ComputerAction {
    action: String,
    coordinate: Option<[i32; 2]>,
    text: Option<String>,
}

#[tauri::command]
fn desktop_screenshot(max_side: Option<u32>) -> Result<serde_json::Value, String> {
    let side = max_side.unwrap_or(1280);
    let (w, h, url) = bridge::capture::screenshot_primary_canvas(side)?;
    Ok(serde_json::json!({ "width": w, "height": h, "data_url": url }))
}

#[tauri::command]
fn desktop_computer(action: ComputerAction) -> Result<(), String> {
    match action.action.as_str() {
        "left_click" | "right_click" | "double_click" => {
            let [x, y] = action.coordinate.ok_or_else(|| "coordinate required".to_string())?;
            let btn = if action.action == "right_click" { "right" } else { "left" };
            bridge::input::mouse_click(x, y, btn)?;
            if action.action == "double_click" {
                bridge::input::mouse_click(x, y, btn)?;
            }
            Ok(())
        }
        "type" => bridge::input::type_text(&action.text.unwrap_or_default()),
        "wait" => Ok(()),
        other => Err(format!("unsupported action: {other}")),
    }
}

#[tauri::command]
fn workspace_read_file(path: String) -> Result<String, String> {
    let cfg = load_config();
    let root = cfg
        .workspace_path
        .as_deref()
        .ok_or_else(|| "No workspace selected".to_string())?;
    let root = bridge::fs::normalize_workspace_root(root)?;
    bridge::fs::read_text(&root, &path, 2_000_000)
}

#[tauri::command]
fn workspace_write_file(path: String, content: String) -> Result<(), String> {
    let cfg = load_config();
    let root = cfg
        .workspace_path
        .as_deref()
        .ok_or_else(|| "No workspace selected".to_string())?;
    let root = bridge::fs::normalize_workspace_root(root)?;
    bridge::fs::write_text(&root, &path, &content)
}

#[tauri::command]
fn workspace_list_dir(path: Option<String>) -> Result<Vec<String>, String> {
    let cfg = load_config();
    let root = cfg
        .workspace_path
        .as_deref()
        .ok_or_else(|| "No workspace selected".to_string())?;
    let root = bridge::fs::normalize_workspace_root(root)?;
    bridge::fs::list_dir(&root, path.as_deref().unwrap_or(""))
}

#[tauri::command]
fn workspace_run_terminal(command: String) -> Result<serde_json::Value, String> {
    let cfg = load_config();
    let root = cfg
        .workspace_path
        .as_deref()
        .ok_or_else(|| "No workspace selected".to_string())?;
    let root = bridge::fs::normalize_workspace_root(root)?;
    let (code, output) = bridge::terminal::run_command(&root, &command, 120_000)?;
    Ok(serde_json::json!({ "exit_code": code, "output": output }))
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .on_page_load(|webview, payload| {
            if payload.event() != tauri::webview::PageLoadEvent::Finished {
                return;
            }
            let _ = webview.eval(
                r#"(function(){try{if(!/AlpharouterDesktop/i.test(navigator.userAgent))return;localStorage.setItem('alpharouter:desktop-shell','1');var p=location.pathname;if(p.indexOf('/admin')===0)return;if((p==='/login'||p==='/app'||p.indexOf('/app/')===0)&&!/[?&]desktop=1(?:&|$)/.test(location.search)){var q=location.search?location.search+'&desktop=1':'?desktop=1';location.replace(location.pathname+q+location.hash);}}catch(e){}})();"#,
            );
        })
        .invoke_handler(tauri::generate_handler![
            get_config,
            persist_config,
            consume_setup_request,
            show_setup,
            pick_workspace_folder,
            health_check,
            navigate_app,
            open_main_window,
            open_dot_window,
            desktop_screenshot,
            desktop_computer,
            workspace_read_file,
            workspace_write_file,
            workspace_list_dir,
            workspace_run_terminal,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}