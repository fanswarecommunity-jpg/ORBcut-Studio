use keyring::Entry;

const SERVICE_NAME: &str = "app.orbcut.studio";
const KEY_ACCOUNT: &str = "gemini_api_key";

#[tauri::command]
pub fn save_gemini_api_key(api_key: String) -> Result<(), String> {
    let trimmed = api_key.trim();
    if trimmed.is_empty() {
        return Err("API key cannot be empty".to_string());
    }
    let entry = Entry::new(SERVICE_NAME, KEY_ACCOUNT).map_err(|e| e.to_string())?;
    entry.set_password(trimmed).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn has_gemini_api_key() -> Result<bool, String> {
    let entry = Entry::new(SERVICE_NAME, KEY_ACCOUNT).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(val) => Ok(!val.trim().is_empty()),
        Err(keyring::Error::NoEntry) => Ok(false),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn delete_gemini_api_key() -> Result<(), String> {
    let entry = Entry::new(SERVICE_NAME, KEY_ACCOUNT).map_err(|e| e.to_string())?;
    match entry.delete_credential() {
        Ok(_) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}
