// Both practice pages keep their introductory guidance within reach of the banner.
(() => {
  const guide = document.querySelector('.practice-guide');
  const help = document.querySelector('.practice-help');
  help.addEventListener('click', () => guide.showModal());
  guide.addEventListener('click', event => {
    if (event.target === guide) guide.close();
  });
})();
