/* الزرار العايم بيتخبى وهو نازل بالصفحة ويرجع أول ما تطلع — عشان ما يقعدش
   فوق آخر سطر في أي كارت. مفيش أي لمس للبيانات. */
const fab = document.getElementById('quickFab');
if (fab) {
  let lastY = window.scrollY;
  let ticking = false;
  const update = () => {
    const y = window.scrollY;
    const goingDown = y > lastY + 6;
    const goingUp = y < lastY - 6;
    if (goingDown && y > 140) fab.classList.add('is-tucked');
    else if (goingUp || y < 60) fab.classList.remove('is-tucked');
    lastY = y;
    ticking = false;
  };
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }, { passive: true });
}
