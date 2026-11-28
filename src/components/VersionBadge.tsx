export function VersionBadge() {
  return (
    <div className="version-badge" title={`Build ${__GIT_HASH__}`}>
      v{__APP_VERSION__} · {__GIT_HASH__}
    </div>
  );
}
