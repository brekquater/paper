//! What the host lets the user do: a read-only editor, or commands it denies. Checked where every
//! command runs (`Session::run`) and where buttons ask whether they can (`Session::why_disabled`),
//! so a denied command is refused from every path and greyed out in the interface.
//!
//! It stops the editor doing what the host disallows; it is not a security boundary. The host's
//! server still checks what it accepts.

/// Most deny entries a policy keeps; the rest are dropped.
const MAX_DENY: usize = 1024;

/// The reason a denied command gives, in errors and for greyed-out buttons.
pub const DENIED: &str = "not allowed in this editor";

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Policy {
    /// No command that changes the document runs.
    pub read_only: bool,
    /// Command ids (`review.newComment`) or id prefixes ending in `.*` (`review.*`).
    pub deny: Vec<String>,
}

impl Policy {
    pub fn new(read_only: bool, deny: impl IntoIterator<Item = String>) -> Self {
        Policy { read_only, deny: deny.into_iter().map(|d| d.trim().to_string()).filter(|d| !d.is_empty()).take(MAX_DENY).collect() }
    }

    /// Does the policy refuse command `id` (`mutates`: whether it changes the document)?
    pub fn denies(&self, id: &str, mutates: bool) -> bool {
        (self.read_only && mutates)
            || self.deny.iter().any(|d| match d.strip_suffix('*') {
                Some(prefix) => id.starts_with(prefix),
                None => d == id,
            })
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::{CmdError, Session};

    fn session(policy: Policy) -> Session {
        let mut s = Session::new(crate::blank_document(&paper_geom::Region::default()));
        s.policy = policy;
        s
    }

    #[test]
    fn matches_ids_prefixes_and_document_changes() {
        let p = Policy::new(false, ["review.*".to_string(), " format.bold ".into(), "".into()]);
        assert_eq!(p.deny, ["review.*", "format.bold"]);
        assert!(p.denies("review.newComment", true) && p.denies("format.bold", true));
        assert!(!p.denies("format.boldish", true) && !p.denies("format.italic", true));
        let ro = Policy::new(true, []);
        assert!(ro.denies("text.insert", true) && !ro.denies("caret.right", false));
        assert!(!Policy::default().denies("text.insert", true));
    }

    /// Read-only: nothing that edits runs or is offered; moving, selecting, copying and views do.
    #[test]
    fn read_only_refuses_edits_and_greys_them_out() {
        let mut s = session(Policy::new(true, []));
        let words = s.doc.word_count();
        assert_eq!(s.run("text.insert", &json!({"text": "hi"})), Err(CmdError::Denied("text.insert".into())));
        assert!(matches!(s.run("format.bold", &json!({})), Err(CmdError::Denied(_))));
        assert_eq!(s.doc.word_count(), words);
        assert!(!s.dirty);
        assert_eq!(s.why_disabled("text.insert"), Some(DENIED));
        assert_eq!(s.why_disabled("review.newComment"), Some(DENIED));
        for id in ["caret.docEnd", "select.all", "edit.copy", "view.zoomIn"] {
            assert!(s.run(id, &json!({})).is_ok(), "{id}");
            assert_eq!(s.why_disabled(id), None, "{id}");
        }
    }

    /// A deny list takes out only what it names; the error says what was refused.
    #[test]
    fn deny_list_refuses_only_what_it_names() {
        let mut s = session(Policy::new(false, ["format.bold".to_string(), "review.*".into()]));
        assert!(s.run("text.insert", &json!({"text": "hello"})).is_ok());
        assert!(s.run("select.all", &json!({})).is_ok());
        let e = s.run("format.bold", &json!({}));
        assert_eq!(e.as_ref().map_err(ToString::to_string), Err(format!("format.bold: {DENIED}")));
        assert!(matches!(s.run("review.newComment", &json!({"text": "x"})), Err(CmdError::Denied(_))));
        assert!(s.run("format.italic", &json!({})).is_ok());
        assert_eq!(s.why_disabled("format.bold"), Some(DENIED));
        assert_eq!(s.why_disabled("format.italic"), None);
    }

    /// The policy belongs to the editor, not the document: a new document keeps it.
    #[test]
    fn survives_opening_another_document() {
        let mut s = session(Policy::new(true, []));
        assert!(s.run("file.new", &json!({})).is_ok());
        assert!(matches!(s.run("text.insert", &json!({"text": "x"})), Err(CmdError::Denied(_))));
    }
}
