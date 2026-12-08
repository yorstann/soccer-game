// Derby Senja — commentary: the play-by-play ticker that narrates the match.
// One clear job: keep the last few commentary lines, newest first.

export function createCommentary() {
  return { lines: [] };
}

// Add a line, stamped with the match clock as it stands right now.
export function say(commentary, clockText, text) {
  commentary.lines.unshift({ clock: clockText, text });
  if (commentary.lines.length > 4) commentary.lines.length = 4;
}

export function latestLine(commentary) {
  return commentary.lines.length > 0 ? commentary.lines[0] : null;
}
