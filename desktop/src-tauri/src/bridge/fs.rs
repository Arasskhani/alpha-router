use std::fs;
use std::path::{Component, Path, PathBuf};

pub fn normalize_workspace_root(raw: &str) -> Result<PathBuf, String> {
    let path = PathBuf::from(raw.trim());
    if !path.is_absolute() {
        return Err("workspace path must be absolute".into());
    }
    Ok(path)
}

pub fn resolve_in_workspace(root: &Path, relative: &str) -> Result<PathBuf, String> {
    let mut candidate = root.to_path_buf();
    let rel = Path::new(relative);
    for comp in rel.components() {
        match comp {
            Component::ParentDir => return Err("parent segments not allowed".into()),
            Component::Normal(p) => candidate.push(p),
            Component::CurDir => {}
            _ => return Err("invalid path".into()),
        }
    }
    if !candidate.starts_with(root) {
        return Err("path escapes workspace".into());
    }
    Ok(candidate)
}

pub fn read_text(root: &Path, relative: &str, max_bytes: usize) -> Result<String, String> {
    let path = resolve_in_workspace(root, relative)?;
    let meta = fs::metadata(&path).map_err(|e| e.to_string())?;
    if meta.len() as usize > max_bytes {
        return Err("file too large".into());
    }
    fs::read_to_string(path).map_err(|e| e.to_string())
}

pub fn write_text(root: &Path, relative: &str, content: &str) -> Result<(), String> {
    let path = resolve_in_workspace(root, relative)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(path, content).map_err(|e| e.to_string())
}

pub fn list_dir(root: &Path, relative: &str) -> Result<Vec<String>, String> {
    let path = if relative.is_empty() {
        root.to_path_buf()
    } else {
        resolve_in_workspace(root, relative)?
    };
    let mut names = Vec::new();
    for entry in fs::read_dir(path).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        if let Ok(name) = entry.file_name().into_string() {
            names.push(name);
        }
    }
    names.sort();
    Ok(names)
}