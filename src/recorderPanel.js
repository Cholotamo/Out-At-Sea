/**
 * @module recorderPanel
 * The box at the top of the screen that the recorders share (`pinchRecorder.js`, `knotRecorder.js`): a line of words, MISSED, and COPY and SAVE, which give all of a
 * recording as text. Only its buttons take a touch. Nothing is sent anywhere by itself.
 */

/** `id` of its element, `start`, the first words, `file`, the name it is saved under, `report()`, all of it as text, `missed()`, for the button. Gives `el`, and `say(words, kind)`, `kind` "yes", "no" or none. */
export function makeRecorderPanel(o) {
  var el = document.createElement("div"), line = document.createElement("p"), text = document.createElement("textarea"), all = document.getElementById("recorders");
  function say(words, kind) { line.textContent = words; line.className = kind || ""; }
  function fill() { text.value = o.report(); return text.value; }
  function copy() {
    var words = fill();
    function byHand() { text.hidden = false; text.focus(); text.select(); line.textContent = document.execCommand("copy") ? "Copied. Paste it in the chat." : "Hold on the text below to copy it"; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(words).then(function () { line.textContent = "Copied. Paste it in the chat."; }, byHand); else byHand();
  }
  function save() {
    var file = new File([fill()], o.file, { type: "text/plain" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(function () {}); return; }
    var a = document.createElement("a");
    a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
  }
  if (!all) { all = document.createElement("div"); all.id = "recorders"; document.body.appendChild(all); }
  el.id = o.id;
  el.appendChild(line);
  [["MISSED", o.missed], ["COPY", copy], ["SAVE", save]].forEach(function (b) {
    var button = document.createElement("button");
    button.type = "button"; button.textContent = b[0];
    button.addEventListener("click", b[1]);
    el.appendChild(button);
  });
  text.readOnly = true; text.hidden = true;
  text.addEventListener("blur", function () { text.hidden = true; });
  el.appendChild(text);
  all.appendChild(el);
  say(o.start);
  return { el: el, say: say };
}
