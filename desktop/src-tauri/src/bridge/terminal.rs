use std::path::Path;
use std::process::Command;
use std::time::Duration;

pub fn run_command(workspace: &Path, command: &str, timeout_ms: u64) -> Result<(i32, String), String> {
    let child = Command::new("cmd")
        .args(["/C", command])
        .current_dir(workspace)
        .output()
        .map_err(|e| e.to_string())?;
  let _ = timeout_ms;
    let code = child.status.code().unwrap_or(-1);
    let mut out = String::from_utf8_lossy(&child.stdout).into_owned();
    if !child.stderr.is_empty() {
        out.push_str(&String::from_utf8_lossy(&child.stderr));
    }
    if out.len() > 32_000 {
        out.truncate(32_000);
        out.push_str("\n…(truncated)");
    }
    Ok((code, out))
}

pub fn default_timeout() -> Duration {
    Duration::from_secs(120)
}