// Pas de console derrière la fenêtre dans la version distribuée.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{fs, io::Write, path::Path};

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_winrt_notification::Toast;

/// Passé par Windows au démarrage de la session : l'app reste près de l'horloge.
const HIDDEN: &str = "--cachee";
/// Posé une fois dit que la croix ne quitte pas.
const TRAY_EXPLAINED: &str = "croix-expliquee";

fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn toast(app: &AppHandle, title: &str, body: &str) -> Result<(), String> {
    // Windows n'accepte que l'identifiant d'une app installée (raccourci du menu Démarrer).
    let id = if cfg!(debug_assertions) {
        Toast::POWERSHELL_APP_ID
    } else {
        &app.config().identifier
    };
    let handle = app.clone();
    Toast::new(id)
        .title(title)
        .text1(body)
        .on_activated(move |_| {
            show_window(&handle);
            Ok(())
        })
        .show()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn notify(app: AppHandle, title: String, body: String) -> Result<(), String> {
    toast(&app, &title, &body)
}

/// Écrit dans `dir` sans jamais remplacer un fichier : « nom (2).json » au besoin.
fn write_new(dir: &Path, name: &str, contents: &str) -> Result<String, String> {
    // Un simple nom de fichier JSON, jamais un chemin.
    let stem = name.strip_suffix(".json").unwrap_or_default();
    if stem.is_empty() || !stem.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err("Nom de fichier refusé.".into());
    }
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    for n in 1..1000 {
        let name = if n == 1 { format!("{stem}.json") } else { format!("{stem} ({n}).json") };
        match fs::File::create_new(dir.join(&name)) {
            Ok(mut file) => {
                file.write_all(contents.as_bytes()).and_then(|()| file.sync_all()).map_err(|e| e.to_string())?;
                return Ok(name);
            }
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {}
            Err(e) => return Err(e.to_string()),
        }
    }
    Err("Trop de fichiers du même nom.".into())
}

/// Enregistre une sauvegarde dans Téléchargements et rend le nom du fichier.
#[tauri::command]
fn save_backup(app: AppHandle, name: String, contents: String) -> Result<String, String> {
    let dir = app.path().download_dir().map_err(|e| e.to_string())?;
    write_new(&dir, &name, &contents)
}

#[tauri::command]
fn autostart(app: AppHandle) -> Result<bool, String> {
    app.autolaunch().is_enabled().map_err(|e| e.to_string())
}

#[tauri::command]
fn set_autostart(app: AppHandle, on: bool) -> Result<(), String> {
    let launcher = app.autolaunch();
    if on { launcher.enable() } else { launcher.disable() }.map_err(|e| e.to_string())
}

fn explain_tray_once(app: &AppHandle) {
    let Ok(dir) = app.path().app_data_dir() else { return };
    let mark = dir.join(TRAY_EXPLAINED);
    if mark.exists() {
        return;
    }
    let told = toast(
        app,
        "Hability reste ouverte",
        "Tes rappels continuent. Pour quitter : clic droit sur l’icône près de l’horloge.",
    );
    if told.is_ok() && fs::create_dir_all(&dir).is_ok() {
        let _ = fs::write(mark, "");
    }
}

fn main() {
    tauri::Builder::default()
        // En premier : un second lancement montre la fenêtre déjà ouverte, puis s'arrête.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show_window(app)))
        .plugin(tauri_plugin_autostart::Builder::new().arg(HIDDEN).app_name("Hability").build())
        .invoke_handler(tauri::generate_handler![notify, save_backup, autostart, set_autostart])
        .setup(|app| {
            let open = MenuItem::with_id(app, "ouvrir", "Ouvrir Hability", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quitter", "Quitter", true, None::<&str>)?;
            let mut tray = TrayIconBuilder::with_id("principal")
                .tooltip("Hability")
                .menu(&Menu::with_items(app, &[&open, &quit])?)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "ouvrir" => show_window(app),
                    "quitter" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_window(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            if !std::env::args().any(|arg| arg == HIDDEN) {
                show_window(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
                explain_tray_once(window.app_handle());
            }
        })
        .run(tauri::generate_context!())
        .expect("Hability n'a pas pu démarrer");
}

#[cfg(test)]
mod tests {
    use super::write_new;

    #[test]
    fn une_sauvegarde_n_en_remplace_jamais_une_autre() {
        let dir = std::env::temp_dir().join(format!("hability-test-{}", std::process::id()));
        assert_eq!(write_new(&dir, "suivi-2027-01-01.json", "a").unwrap(), "suivi-2027-01-01.json");
        assert_eq!(write_new(&dir, "suivi-2027-01-01.json", "é").unwrap(), "suivi-2027-01-01 (2).json");
        assert_eq!(std::fs::read_to_string(dir.join("suivi-2027-01-01.json")).unwrap(), "a");
        assert_eq!(std::fs::read_to_string(dir.join("suivi-2027-01-01 (2).json")).unwrap(), "é");
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn un_chemin_est_refuse() {
        for name in ["../x.json", "C:\\x.json", "a/b.json", ".json", "x.exe", "x"] {
            assert!(write_new(&std::env::temp_dir(), name, "").is_err(), "{name}");
        }
    }
}
