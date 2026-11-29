// Shared header: the narrow-window menu closes on Escape, on a click outside,
// and after a link. Plain script, no third-party code. Without it the menu
// still opens and closes from its button.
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
