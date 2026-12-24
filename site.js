// Shared header: the narrow-window menu closes on Escape, on a click outside,
// and after a link. Plain script, no third-party code. Without it the menu
// still opens and closes from its button.
// Support: a link to a closed question opens it. The address is on the question,
// which stays visible, so the browser alone would leave the answer closed.
(function () {
  function openQuestion() {
    var target = location.hash && document.getElementById(location.hash.slice(1));
    var summary = target && target.closest("summary");
    if (summary) summary.parentNode.open = true;
  }
  window.addEventListener("hashchange", openQuestion);
  openQuestion();
})();

(function () {
  var menu = document.querySelector(".nav-menu");
  if (!menu) return;
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && menu.open) {
      menu.open = false;
      menu.querySelector("summary").focus();
    }
  });
  document.addEventListener("click", function (event) {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener("click", function (event) {
    if (event.target.closest("a")) menu.open = false;
  });
})();
