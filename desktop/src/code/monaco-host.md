# Code mode (v1)

Project and Agent Studio chat stays in the main WebView (`/app/projects/...`).
Local file edits use Tauri commands:

- `workspace_read_file`
- `workspace_write_file`
- `workspace_list_dir`
- `workspace_run_terminal`

Set `workspace_path` in config via `persist_config` after the user picks a folder in a future UI hook.
Agents apply patches through the desktop bridge; the server orchestrates models and governance.