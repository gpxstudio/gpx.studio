//! What the app asks of the system, outside of the files.

use std::path::PathBuf;

use tauri::{AppHandle, Runtime};
use tauri_plugin_opener::OpenerExt;

/// Opens a web page (or an email to write) with the app of the system for it: the links of the
/// page are not followed in the window of the app. Only `http`, `https` and `mailto` addresses are
/// opened.
#[tauri::command(async)]
pub fn open_url<R: Runtime>(app: AppHandle<R>, url: String) -> Result<(), String> {
    let allowed = ["http://", "https://", "mailto:"];
    if !allowed.iter().any(|scheme| url.starts_with(scheme)) {
        return Err(format!("{url} is not a web address"));
    }
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|error| error.to_string())
}

/// Shows a file or a folder in the file manager of the system (the Finder...).
#[tauri::command(async)]
pub fn reveal_path<R: Runtime>(app: AppHandle<R>, path: PathBuf) -> Result<(), String> {
    app.opener()
        .reveal_item_in_dir(path)
        .map_err(|error| error.to_string())
}

/// Fetches an image from the process of the app, for the imagery servers that refuse the origin
/// of the window (`tauri://localhost`): sent from here, the request has no origin, and CORS does
/// not apply. Only `https` addresses are fetched; what is not an image comes back empty.
#[tauri::command(async)]
pub async fn fetch_image(url: String) -> Result<crate::bytes::Bytes, String> {
    use std::sync::OnceLock;
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();

    if !url.starts_with("https://") {
        return Err(format!("{url} is not an https address"));
    }
    let client = CLIENT.get_or_init(|| {
        if rustls::crypto::CryptoProvider::get_default().is_none() {
            // it can only fail if another thread installed one in between
            let _ = rustls::crypto::ring::default_provider().install_default();
        }
        reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .expect("the HTTP client")
    });
    let response = client
        .get(&url)
        .send()
        .await
        .map_err(|error| error.to_string())?;
    let is_image = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|value| value.starts_with("image/"));
    if !response.status().is_success() || !is_image {
        return Ok(crate::bytes::Bytes::new(Vec::new()));
    }
    let bytes = response.bytes().await.map_err(|error| error.to_string())?;
    Ok(crate::bytes::Bytes::new(bytes.to_vec()))
}
