const form = document.querySelector("form");
const link = document.querySelector("#link");
function extract(value) {
  return value.trim().split("#join=").pop();
}
form.addEventListener(
  "submit",
  () => (document.querySelector("#invite").value = extract(link.value)),
);
if (location.hash.startsWith("#join=")) {
  link.value = extract(location.hash);
  history.replaceState(null, "", location.pathname);
  form.requestSubmit();
}
