use super::*;
use crate::dialogs::host::FormHost;

/// One frame of the app in `ctx`, so the dialog host shows, settles and answers what was asked
/// since the last one. A test keeps one context, so what the host keeps in egui memory lasts
/// between frames.
fn pump(a: &mut WordApp, ctx: &egui::Context) {
    crate::test_harness::pass(ctx, a, egui::RawInput::default());
}

/// The key of the dialog the host has open, if any.
fn open_key(a: &WordApp) -> Option<String> {
    a.dialog_host.open_dialogs().into_iter().find_map(|d| d.key)
}

/// The JSON fields of the open dialog `key`.
fn fields_of(a: &WordApp, key: &str) -> Option<Value> {
    a.dialog_host.open_dialogs().into_iter().find(|d| d.key.as_deref() == Some(key)).and_then(|d| d.fields)
}

/// With the whole table selected, a row check box the rows differ in shows as mixed and
/// changes nothing left alone; clicked, OK sets it for every selected row.
#[test]
fn table_properties_dialog_sets_every_selected_row() {
    let mut a = app();
    a.run("insert.table", json!({"rows": 3, "cols": 2})).unwrap();
    a.run("table.properties", json!({"allowBreak": false})).unwrap();
    a.run("table.selectTable", json!({})).unwrap();
    a.run("table.properties", json!({})).unwrap();
    let ctx = crate::test_harness::context();
    pump(&mut a, &ctx);
    let Some(host) = a.dialog_host.get::<FormHost<dialogs::TableProperties>>() else { panic!("no table dialog: {:?}", open_key(&a)) };
    let mixed = &host.form().form.mixed;
    assert!(mixed.contains("allowBreak") && !mixed.contains("headerRow"), "{mixed:?}");
    // OK with the mixed box left alone changes no row.
    let rows_breaking = |a: &WordApp| {
        let (tp, _, _) = a.session.sel.focus.path.cell().unwrap();
        a.session.doc.table(a.session.sel.focus.story, &tp).unwrap().rows.iter().map(|r| r.props.cant_split).collect::<Vec<_>>()
    };
    let before = rows_breaking(&a);
    let depth = a.session.undo_depth();
    let id = a.dialog_host.open_dialogs().first().map(|d| d.id).expect("the dialog is open");
    // The held OK files on the first confirm after a shown pass and finishes on a later one: the
    // return says nothing, the passes and the document do.
    let _ = a.dialog_host.confirm_by_id(&ctx, id);
    for _ in 0..3 {
        pump(&mut a, &ctx);
    }
    assert!(a.dialog_host.open_dialogs().is_empty(), "OK closes the dialog");
    assert_eq!(rows_breaking(&a), before, "a mixed box left alone changes nothing");
    assert_eq!(a.session.undo_depth(), depth, "and records no edit");
    a.run("table.selectTable", json!({})).unwrap();
    a.run("table.properties", json!({})).unwrap();

    // Drawn: one click on the mixed box turns breaking on for every row.
    let mut h = crate::test_harness::builder().with_size(egui::vec2(1440.0, 900.0)).build_eframe(|_| a);
    for _ in 0..4 {
        h.step();
    }
    h.get_by_label("Allow row to break across pages").click();
    for _ in 0..4 {
        h.step();
    }
    h.get_by_label("OK").click();
    for _ in 0..4 {
        h.step();
    }
    let a = h.state();
    assert!(a.dialog_host.open_dialogs().is_empty(), "OK closes the dialog");
    let (tp, _, _) = a.session.sel.focus.path.cell().unwrap();
    let t = a.session.doc.table(a.session.sel.focus.story, &tp).unwrap();
    assert_eq!(t.rows.iter().map(|r| r.props.cant_split).collect::<Vec<_>>(), [false, false, false]);
    let g = dialogs::TableForm::read(a).unwrap();
    assert!(g.mixed.is_empty() && g.allow_break, "reopened, the box is plainly on");
}

/// Table Layout › Cell Margins opens with the table defaults and does not replace imported
/// values until the user changes a value and confirms.
#[test]
fn cell_margins_button_preserves_existing_values_until_confirmed() {
    let mut a = app();
    a.run("insert.table", json!({"rows": 1, "cols": 1})).unwrap();
    let (tp, _, _) = a.session.sel.focus.path.cell().unwrap();
    let table = a.session.doc.table_mut(a.session.sel.focus.story, &tp).unwrap();
    table.props.cell_margins = Some([3.0, 6.0, 9.0, 12.0]);
    table.rows[0].cells[0].props.margins = Some([1.0, 2.0, 3.0, 4.0]);

    let ctx = crate::test_harness::context();
    let frame = |a: &mut WordApp| pump(a, &ctx);
    // A dialog opens once the window's context is known: after its first frame.
    frame(&mut a);
    let id = dialogs::open(&mut a, "tableCellMargins", &json!({})).expect("the dialog opens");
    frame(&mut a);
    let fields = fields_of(&a, "tableCellMargins").expect("the dialog has fields");
    let side = |k: &str| fields.get(k).and_then(Value::as_f64);
    assert_eq!((side("top"), side("left"), side("bottom"), side("right")), (Some(3.0), Some(6.0), Some(9.0), Some(12.0)));
    let depth = a.session.undo_depth();
    // The return of `confirm_by_id` is not asserted: the held OK finishes on a later pass.
    let _ = a.dialog_host.confirm_by_id(&ctx, id);
    for _ in 0..3 {
        frame(&mut a);
    }
    let table = a.session.doc.table(a.session.sel.focus.story, &tp).unwrap();
    assert_eq!(table.props.cell_margins, Some([3.0, 6.0, 9.0, 12.0]), "an untouched dialog does not reset margins");
    assert_eq!(a.session.undo_depth(), depth, "an untouched dialog writes no table props");

    let id = dialogs::open(&mut a, "tableCellMargins", &json!({})).expect("the dialog opens");
    frame(&mut a);
    a.dialog_host.set_json_field(&ctx, id, "right", json!(18.0)).unwrap();
    frame(&mut a);
    let _ = a.dialog_host.confirm_by_id(&ctx, id);
    for _ in 0..3 {
        frame(&mut a);
    }
    let table = a.session.doc.table(a.session.sel.focus.story, &tp).unwrap();
    assert_eq!(table.props.cell_margins, Some([3.0, 6.0, 9.0, 18.0]));
    assert_eq!(table.rows[0].cells[0].props.margins, Some([1.0, 2.0, 3.0, 4.0]), "cell-specific margins remain intact");

    // A table with no direct margins stays without them: the style's or fallback margins the
    // dialog shows are not written back.
    let mut b = app();
    b.run("insert.table", json!({"rows": 1, "cols": 1})).unwrap();
    let (tp, _, _) = b.session.sel.focus.path.cell().unwrap();
    assert_eq!(b.session.doc.table(b.session.sel.focus.story, &tp).unwrap().props.cell_margins, None);
    let ctx = crate::test_harness::context();
    pump(&mut b, &ctx);
    let id = dialogs::open(&mut b, "tableCellMargins", &json!({})).expect("the dialog opens");
    pump(&mut b, &ctx);
    let depth = b.session.undo_depth();
    let _ = b.dialog_host.confirm_by_id(&ctx, id);
    for _ in 0..3 {
        pump(&mut b, &ctx);
    }
    assert_eq!(b.session.doc.table(b.session.sel.focus.story, &tp).unwrap().props.cell_margins, None, "untouched, no direct margins appear");
    assert_eq!(b.session.undo_depth(), depth);
}

/// A password-protected document asks for its password (after Save Changes) instead of
/// opening blank; scripts get the error instead of a dialog; Encrypt with Password asks for one.
#[test]
fn password_protected_documents_ask_for_the_password() {
    let dir = scratch("password");
    let path = dir.join("locked.docx");
    let mut s = Session::new(paper_doc::Document::from_text("Locked away"));
    s.run("file.save", &json!({"path": path.to_string_lossy(), "password": "sesame"})).unwrap();

    let ctx = crate::test_harness::context();
    let mut a = typed();
    assert!(a.execute("file.open", json!({"path": path.to_string_lossy()})).is_err(), "a script gets the error");
    assert_eq!(open_key(&a), None);
    a.run("file.open", json!({"path": path.to_string_lossy()})).unwrap();
    pump(&mut a, &ctx);
    assert_eq!(open_key(&a).as_deref(), Some("password"));
    assert!(body_text(&a).contains(UNSAVED), "nothing opens until the password fits");
    let state = fields_of(&a, "password").expect("the prompt has fields").to_string();
    assert!(state.contains("locked.docx") && !state.contains("sesame"));

    let mut b = app();
    b.run("file.encrypt", json!({})).unwrap();
    pump(&mut b, &ctx);
    assert_eq!(open_key(&b).as_deref(), Some("encryptPassword"));
    let mut c = app();
    c.run("file.encrypt", json!({"password": null})).unwrap();
    pump(&mut c, &ctx);
    assert_eq!(open_key(&c), None, "null removes the password without asking");
    let _ = std::fs::remove_dir_all(&dir);
}

/// Find, Replace and Go To open as in Word. Ctrl+F puts the keyboard in the Navigation
/// pane's search box (with the selected text in it), not a dialog.
#[test]
fn find_replace_and_go_to_keys_like_word() {
    let mut h = crate::test_harness::builder().with_size(egui::vec2(1440.0, 900.0)).build_eframe(|_| app());
    for _ in 0..6 {
        h.step();
    }
    let key = |key, modifiers| egui::Event::Key { key, physical_key: None, pressed: true, repeat: false, modifiers };
    h.event(egui::Event::Text("Kilns fire clay. Kilns cool.".into()));
    h.step();
    let nav_query = |h: &egui_kittest::Harness<WordApp>| h.ctx.data(|d| d.get_temp::<String>(h.state().window_id("nav_query"))).unwrap_or_default();
    // Ctrl+F: the pane, and typing goes into its search box.
    h.event(key(egui::Key::F, egui::Modifiers::COMMAND));
    h.step();
    h.step();
    assert!(h.state().session.view.nav_pane, "the Navigation pane opened");
    assert_eq!(h.state().ui.nav_tab, "results", "Find exposes its results (#2096)");
    assert!(h.state().dialog_host.open_dialogs().is_empty(), "no dialog: {:?}", open_key(h.state()));
    h.event(key(egui::Key::C, egui::Modifiers::NONE));
    h.event(egui::Event::Text("cool".into()));
    h.step();
    h.step();
    assert_eq!(nav_query(&h), "cool", "typed into the pane's search box");
    assert_eq!(h.state().session.find.results.len(), 1);
    assert_eq!(h.state().session.doc.plain_text(paper_doc::StoryRef::Body), "Kilns fire clay. Kilns cool.");
    // Manual navigation remains available until the next search edit.
    h.state_mut().ui.nav_tab = "headings".into();
    h.step();
    assert_eq!(h.state().ui.nav_tab, "headings");
    h.event(egui::Event::Text("missing".into()));
    h.step();
    h.step();
    assert_eq!(h.state().ui.nav_tab, "results", "editing the query reveals even an empty result list");
    assert!(h.state().session.find.results.is_empty());
    // With text selected, Ctrl+F searches for it.
    h.state_mut().ui.nav_tab = "pages".into();
    h.state_mut().run("select.text", json!({"text": "Kilns"})).unwrap();
    let ctx = h.ctx.clone();
    h.state_mut().canvas.focus_page(&ctx);
    h.step();
    h.event(key(egui::Key::F, egui::Modifiers::COMMAND));
    h.step();
    h.step();
    assert_eq!(nav_query(&h), "Kilns");
    assert_eq!(h.state().ui.nav_tab, "results", "Find leaves Pages to show the selected-text matches");
    assert_eq!(h.state().session.find.results.len(), 2);
}
