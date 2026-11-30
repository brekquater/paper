//! The browser component's public contract that does not need a browser: the formats it takes
//! and gives, its error codes and how engine failures map to them. `web.rs` uses it on wasm; its
//! tests run natively.

use std::sync::OnceLock;

/// Formats `load` takes by name. Other extensions the engine knows (`dotx`, `htm`, `markdown`…)
/// still open through the file name; a file with no known extension is opened by its content.
pub const IMPORT_FORMATS: &[&str] = &["docx", "doc", "odt", "rtf", "html", "mht", "md", "txt", "tex", "xml"];

/// Formats `export` gives.
pub const EXPORT_FORMATS: &[&str] = &["docx", "odt", "rtf", "html", "md", "txt", "tex", "pdf"];

/// The error codes the component throws (as `error.code`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Code {
    InvalidArgument,
    UnsupportedFormat,
    MalformedInput,
    PasswordRequired,
    WrongPassword,
    TooLarge,
    UnknownCommand,
    PermissionDenied,
    CommandFailed,
    ExportFailed,
    Destroyed,
}

impl Code {
    pub fn as_str(self) -> &'static str {
        match self {
            Code::InvalidArgument => "invalid-argument",
            Code::UnsupportedFormat => "unsupported-format",
            Code::MalformedInput => "malformed-input",
            Code::PasswordRequired => "password-required",
            Code::WrongPassword => "wrong-password",
            Code::TooLarge => "too-large",
            Code::UnknownCommand => "unknown-command",
            Code::PermissionDenied => "permission-denied",
            Code::CommandFailed => "command-failed",
            Code::ExportFailed => "export-failed",
            Code::Destroyed => "destroyed",
        }
    }
}

/// A failure with its code and a message for people (a file name at most, never content).
#[derive(Debug, PartialEq, Eq)]
pub struct ApiError {
    pub code: Code,
    pub message: String,
}

impl ApiError {
    pub fn new(code: Code, message: impl Into<String>) -> Self {
        ApiError { code, message: message.into() }
    }
}

/// The name `load` passes to the engine: `name` as given, or with `format`'s extension when the
/// host names the format (`"report"` + `docx` → `report.docx`).
pub fn load_name(name: &str, format: Option<&str>) -> Result<String, ApiError> {
    let Some(format) = format.map(|f| f.trim_start_matches('.').to_ascii_lowercase()) else {
        return Ok(name.to_string());
    };
    if !IMPORT_FORMATS.contains(&format.as_str()) {
        return Err(unsupported(&format, IMPORT_FORMATS));
    }
    let stem = match name.rsplit_once('.') {
        Some((stem, _)) if !stem.is_empty() => stem,
        _ if name.is_empty() => "document",
        _ => name,
    };
    Ok(format!("{stem}.{format}"))
}

/// The file name an export of `format` is written as, or why `format` can't be exported.
pub fn export_name(format: &str) -> Result<String, ApiError> {
    let format = format.trim_start_matches('.').to_ascii_lowercase();
    if EXPORT_FORMATS.contains(&format.as_str()) { Ok(format!("document.{format}")) } else { Err(unsupported(&format, EXPORT_FORMATS)) }
}

fn unsupported(format: &str, known: &[&str]) -> ApiError {
    ApiError::new(Code::UnsupportedFormat, format!("unsupported format {format:?}; one of {}", known.join(", ")))
}

/// The code for an engine error from opening a file.
pub fn open_error(message: String) -> ApiError {
    let code = if paper_engine::io::needs_password(&message) {
        Code::PasswordRequired
    } else if paper_engine::io::wrong_password(&message) {
        Code::WrongPassword
    } else if message.contains("unsupported format") || message.contains("not a document or text file") {
        Code::UnsupportedFormat
    } else {
        Code::MalformedInput
    };
    ApiError::new(code, message)
}

/// The engine's command ids, sorted: what `commands()` lists and the TypeScript type names.
pub fn command_ids() -> &'static [&'static str] {
    static IDS: OnceLock<Vec<&'static str>> = OnceLock::new();
    IDS.get_or_init(|| {
        let mut ids: Vec<&'static str> = paper_engine::cmd::registry().all().iter().map(|s| s.id).collect();
        ids.sort_unstable();
        ids.dedup();
        ids
    })
}

/// Is `id` a command `execute` can run: an engine command or one of the interface's `ui.*` ones?
pub fn is_command(id: &str) -> bool {
    id.starts_with("ui.") || command_ids().binary_search(&id).is_ok()
}

#[cfg(test)]
mod tests;
