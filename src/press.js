// UX step 1: makes a clickable row or link work from the keyboard and in a screen reader.
// Use a real <button> where you can. Use press() where the element is a full-width row or sits inside a sentence.
function onKeyDown(e) {
  if (e.target !== e.currentTarget || e.repeat) return;   // a key pressed on something inside the row is not for the row
  if (e.key !== "Enter" && e.key !== " ") return;
  e.preventDefault();
  e.currentTarget.click();
}

export function press(onClick) {
  return { role: "button", tabIndex: 0, onClick, onKeyDown };
}

// For a row that has its own buttons inside (Pin, Delete...). It gets no "button" role, because a screen reader
// would then hide the buttons inside it.
export function pressRow(onClick) {
  return { tabIndex: 0, onClick, onKeyDown };
}
