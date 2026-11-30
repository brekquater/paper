use super::*;

#[test]
fn load_name_takes_the_hosts_format() {
    assert_eq!(load_name("report.bin", Some("docx")), Ok("report.docx".into()));
    assert_eq!(load_name("report", Some(".DOCX")), Ok("report.docx".into()));
    assert_eq!(load_name("", Some("md")), Ok("document.md".into()));
    assert_eq!(load_name("notes.txt", None), Ok("notes.txt".into()));
    assert_eq!(load_name("a.doc", Some("exe")).map_err(|e| e.code), Err(Code::UnsupportedFormat));
}

#[test]
fn export_name_checks_the_format() {
    assert_eq!(export_name("pdf"), Ok("document.pdf".into()));
    assert_eq!(export_name(".Docx"), Ok("document.docx".into()));
    assert_eq!(export_name("png").map_err(|e| e.code), Err(Code::UnsupportedFormat));
}

/// Every listed format really opens and saves through the engine.
#[test]
fn listed_formats_round_trip_through_the_engine() {
    let doc = paper_engine::blank_document(&paper_geom::Region::default());
    for f in EXPORT_FORMATS {
        let bytes = paper_engine::io::save_bytes(&format!("d.{f}"), &doc);
        assert!(bytes.is_ok(), "export {f}: {bytes:?}");
    }
    for f in IMPORT_FORMATS.iter().filter(|f| EXPORT_FORMATS.contains(f)) {
        let bytes = paper_engine::io::save_bytes(&format!("d.{f}"), &doc).unwrap_or_default();
        let opened = paper_engine::io::open_bytes_with(&format!("d.{f}"), &bytes, None);
        assert!(opened.is_ok(), "import {f}: {:?}", opened.err());
    }
}

#[test]
fn open_errors_get_codes() {
    let code = |name: &str, bytes: &[u8], pw: Option<&str>| paper_engine::io::open_bytes_with(name, bytes, pw).err().map(|e| open_error(e).code);
    assert_eq!(code("x.zzz", &[0, 159, 146, 150, 0, 1, 2, 255], None), Some(Code::UnsupportedFormat));
    assert_eq!(code("x.docx", b"PK\x03\x04 not really a zip", None), Some(Code::MalformedInput));

    let doc = paper_engine::blank_document(&paper_geom::Region::default());
    let locked = paper_engine::io::save_bytes_with("x.docx", &doc, Some("s3cret"), &Default::default());
    let locked = locked.unwrap_or_default();
    assert_eq!(code("x.docx", &locked, None), Some(Code::PasswordRequired));
    assert_eq!(code("x.docx", &locked, Some("nope")), Some(Code::WrongPassword));
    assert_eq!(code("x.docx", &locked, Some("s3cret")), None);
}

#[test]
fn commands_are_the_engine_registry() {
    let ids = command_ids();
    assert!(ids.len() > 500, "{} commands", ids.len());
    assert!(ids.windows(2).all(|w| w[0] < w[1]));
    assert!(is_command("format.bold") && is_command("ui.crop"));
    assert!(!is_command("format.nope"));
}

/// `packages/paper/src/commands.ts` is generated from the registry; regenerate it with
/// `PAPER_UPDATE_COMMANDS=1 cargo test -p paper-web commands_ts`.
#[test]
fn commands_ts_matches_the_registry() {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packages/paper/src/commands.ts");
    let mut want = String::from(
        "// Generated from the engine's command registry by `apps/paper-web/src/api/tests.rs`; do not edit.\n\
         // Experimental until 1.0: engine command ids may be renamed.\n\n\
         export const COMMANDS = [\n",
    );
    for id in command_ids() {
        want.push_str(&format!("  '{id}',\n"));
    }
    want.push_str("] as const;\n\n/** An engine command id, or an interface command (`ui.*`). */\nexport type CommandId = (typeof COMMANDS)[number] | `ui.${string}`;\n");
    if std::env::var_os("PAPER_UPDATE_COMMANDS").is_some() {
        assert!(std::fs::write(&path, &want).is_ok(), "write {}", path.display());
    }
    let have = std::fs::read_to_string(&path).unwrap_or_default().replace("\r\n", "\n");
    assert!(have == want, "{} is stale; regenerate with PAPER_UPDATE_COMMANDS=1 cargo test -p paper-web commands_ts", path.display());
}

#[test]
fn basic_toolbar_names_real_commands_and_hides_every_built_in_tab() {
    for (_, ids) in BASIC_GROUPS {
        for id in ids.iter().chain(BASIC_QAT) {
            assert!(is_command(id), "{id} is not a command");
        }
    }
    let (layout, file) = toolbar("basic", None).unwrap_or_default();
    assert!(!file);
    let read = paper_engine::RibbonLayout::from_value(&layout);
    let shown: Vec<_> = read.tabs().iter().filter(|t| !t.hidden).map(|t| t.name.clone()).collect();
    assert_eq!(shown, ["Basic"]);
    assert_eq!(read.qat(), BASIC_QAT);
}

#[test]
fn toolbar_presets_and_custom_layouts() {
    assert_eq!(toolbar("full", None).map(|t| t.1), Ok(true));
    let custom = toolbar("custom", Some(r#"{"tabs": [{"name": "Draw", "hidden": true}]}"#));
    assert_eq!(custom.map(|t| t.1), Ok(true));
    assert_eq!(toolbar("custom", Some("[1]")).map_err(|e| e.code), Err(Code::InvalidArgument));
    assert_eq!(toolbar("custom", Some("{nope")).map_err(|e| e.code), Err(Code::InvalidArgument));
    assert_eq!(toolbar("tiny", None).map_err(|e| e.code), Err(Code::InvalidArgument));
}

/// Through the engine: the basic layout is what the ribbon then shows.
#[test]
fn basic_toolbar_applies_through_customize_ribbon() {
    let mut s = paper_engine::Session::new(paper_engine::blank_document(&paper_geom::Region::default()));
    let (layout, _) = toolbar("basic", None).unwrap_or_default();
    let r = s.run("tools.customizeRibbon", &serde_json::json!({"layout": layout}));
    assert!(r.is_ok(), "{r:?}");
    let shown: Vec<_> = s.ribbon.tabs().iter().filter(|t| !t.hidden).map(|t| t.name.clone()).collect();
    assert_eq!(shown, ["Basic"]);
}
