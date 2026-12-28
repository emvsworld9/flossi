  function wrappedBeats() {
    const month = previousMonthKey(currentMonthKey());
    const monthName = formatMonth(month);
    const transactions = list(state().transactions).filter(tx => String(tx.date || '').startsWith(month));
    const income = transactions.filter(tx => tx.type === 'income').reduce((sum, tx) => sum + toEGP(tx.amount, tx.currency, state().rates), 0);
    const expenses = transactions.filter(tx => tx.type === 'expense').reduce((sum, tx) => sum + toEGP(tx.amount, tx.currency, state().rates), 0);
    if (!transactions.length) {
      return [wrappedSlide(0, 'wrapped-cover wrapped-solo', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>🧾</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>حكاية الشهر</p>
        <h3 ${beatEl(200, 'left', 'wrapped-month')}>${escapeHTML(monthName)}</h3>
        <div ${beatEl(300, 'up', 'wrapped-empty-mark')} aria-hidden="true"><span></span><span></span><span></span></div>
        <p ${beatEl(380, '', 'wrapped-empty-title')}>الشهر ده لسه من غير حركات</p>
        <p ${beatEl(470, 'up', 'wrapped-empty-copy')}>مفيش أرقام محفوظة للشهر ده، ومش هنخمن. أول حركة تسجّلها، اللقطة دي تبدأ تتكوّن لوحدها.</p>
        <div ${beatEl(600, 'up', 'wrapped-ghosts')} aria-hidden="true"><span>المبلغ اللي صرفته</span><span>أكتر حاجة صرفت فيها</span><span>أكبر يوم في الشهر</span><span>اللي فضل معاك</span></div>
      `, true)];
    }
    const slides = [];
    const daysInMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
    const categoryTotals = new Map();
    const categoryCounts = new Map();
    for (const tx of transactions.filter(item => item.type === 'expense')) {
      const key = getTransactionCategoryKey(tx, 'other'); const meta = getCategory(key, state().categories);
      const name = meta?.name || tx.cat || tx.category || 'أخرى';
      categoryTotals.set(key, { name, icon: meta?.icon || '', amount: (categoryTotals.get(key)?.amount || 0) + toEGP(tx.amount, tx.currency, state().rates) });
      categoryCounts.set(key, { name, icon: meta?.icon || '', count: (categoryCounts.get(key)?.count || 0) + 1, amount: (categoryCounts.get(key)?.amount || 0) + toEGP(tx.amount, tx.currency, state().rates) });
    }
    const ranked = [...categoryTotals.values()].sort((a, b) => b.amount - a.amount);
    const topCategory = ranked[0];
    const mostRepeated = [...categoryCounts.values()].sort((a, b) => b.count - a.count)[0];
    const biggest = transactions.filter(tx => tx.type !== 'transfer' && tx.type !== 'withdrawal').sort((a, b) => toEGP(b.amount, b.currency, state().rates) - toEGP(a.amount, a.currency, state().rates))[0];
    const biggestCategory = biggest ? (getCategory(getTransactionCategoryKey(biggest, 'other'), state().categories)?.name || '') : '';
    const dailyTotals = new Map();
    for (const tx of transactions.filter(item => item.type === 'expense')) {
      const day = String(tx.date || '').slice(8, 10);
      dailyTotals.set(day, (dailyTotals.get(day) || 0) + toEGP(tx.amount, tx.currency, state().rates));
    }
    const peak = [...dailyTotals.entries()].sort((a, b) => b[1] - a[1])[0];
    const peakAmount = peak?.[1] || 0;
    const peakDay = peak?.[0] || '';
    const spendingDays = dailyTotals.size;
    const dailyAverage = Math.round(expenses / daysInMonth);
    const spendingAverage = spendingDays > 0 ? Math.round(expenses / spendingDays) : 0;
    const net = income - expenses;
    const savedRate = income > 0 ? Math.round((net / income) * 100) : 0;
    const previousMonth = previousMonthKey(month);
    const previousExpenses = list(state().transactions)
      .filter(tx => tx.type === 'expense' && String(tx.date || '').startsWith(previousMonth))
      .reduce((sum, tx) => sum + toEGP(tx.amount, tx.currency, state().rates), 0);

    /* ١) الغلاف: الشهر والمبلغ الكبير */
    const coverValue = expenses > 0 ? expenses : income;
    const coverLabel = expenses > 0 ? 'صرفت الشهر ده' : 'دخل الشهر ده';
    const coverNote = expenses > 0
      ? `${countLabel(transactions.length)} · متوسط ${money(dailyAverage)} في اليوم`
      : `${countLabel(transactions.length)} مسجّلة`;
    slides.push(wrappedSlide(slides.length, 'wrapped-cover', `
      <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>💰</span></div>
      <p ${beatEl(120, '', 'wrapped-kicker')}>حكاية الشهر</p>
      <h3 ${beatEl(200, 'left', 'wrapped-month')}>${escapeHTML(monthName)}</h3>
      <p ${beatEl(300, '', 'wrapped-label')}>${coverLabel}</p>
      <b ${beatEl(360, 'pop', 'wrapped-figure')} data-count="${Math.round(coverValue)}">${wrappedAmount(coverValue)}</b>
      <p ${beatEl(560, 'up', 'wrapped-sub')}>${escapeHTML(coverNote)}</p>
    `, true));

    /* ٢) أكبر فئة */
    if (topCategory) {
      const share = expenses > 0 ? Math.round((topCategory.amount / expenses) * 100) : 0;
      const rows = ranked.slice(0, 3).map((item, index) => `<div ${beatEl(620 + index * 120, '', 'wrapped-cat')}><span class="wrapped-cat-name">${escapeHTML(item.name)}</span><span class="wrapped-cat-value">${escapeHTML(money(item.amount))}</span><span class="wrapped-cat-track"><i class="wrapped-cat-fill" style="--w:${wrappedScale(Math.max(6, (item.amount / topCategory.amount) * 100))};--d:${800 + index * 120};--cat:var(${WRAPPED_CAT_COLORS[index % WRAPPED_CAT_COLORS.length]})"></i></span></div>`).join('');
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>${escapeHTML(topCategory.icon || '🧾')}</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>أكتر حاجة صرفت فيها</p>
        <h3 ${beatEl(200, 'left', 'wrapped-month')}>${escapeHTML(topCategory.name)}</h3>
        <b ${beatEl(280, 'pop', 'wrapped-figure')} data-count="${Math.round(topCategory.amount)}">${wrappedAmount(topCategory.amount)}</b>
        <div ${beatEl(470, 'up', 'wrapped-badge')}><b data-count-plain="${share}" data-suffix="%">${share}%</b><span>من مصروف الشهر</span></div>
        <div class="wrapped-cats">${rows}</div>
      `));
    }

    /* ٣) أكبر يوم — المخطط، خط المتوسط، والعلم اللي بينزل على اليوم */
    if (peakAmount > 0) {
      const bars = Array.from({ length: daysInMonth }, (_, index) => {
        const day = String(index + 1).padStart(2, '0');
        const value = dailyTotals.get(day) || 0;
        const height = value > 0 ? Math.max(6, Math.round((value / peakAmount) * 100)) : 3;
        const classes = ['', value > 0 ? '' : 'is-zero', day === peakDay ? 'is-peak' : ''].filter(Boolean).join(' ');
        return `<i class="${classes}" style="--h:${wrappedScale(height)};--d:${420 + index * 10}"></i>`;
      }).join('');
      const timesAverage = dailyAverage > 0 ? Math.round(peakAmount / dailyAverage) : 0;
      const peakIndex = Math.max(0, Number(peakDay) - 1);
      const peakSpot = daysInMonth > 1 ? ((peakIndex + .5) / daysInMonth) * 100 : 50;
      const averageLine = dailyAverage > 0 ? `<span class="wrapped-avg" style="--y:${wrappedScale((dailyAverage / peakAmount) * 100)}" aria-hidden="true"><b>متوسط ${escapeHTML(money(dailyAverage))}</b></span>` : '';
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>📅</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>أكبر يوم صرف</p>
        <h3 ${beatEl(200, 'left', 'wrapped-month')}>${escapeHTML(formatDate(`${month}-${peakDay}`))}</h3>
        <b ${beatEl(280, 'pop', 'wrapped-figure')} data-count="${Math.round(peakAmount)}">${wrappedAmount(peakAmount)}</b>
        ${timesAverage > 1
          ? `<div ${beatEl(450, 'up', 'wrapped-badge')}><b data-count-plain="${timesAverage}" data-suffix="×">${wrappedDigits.format(timesAverage)}×</b><span>متوسط يومك</span></div>`
          : `<p ${beatEl(450, 'up', 'wrapped-sub')}>أكبر يوم في الشهر</p>`}
        <div class="wrapped-chart">
          <div class="wrapped-bars" aria-hidden="true">${bars}</div>
          ${averageLine}
          <span class="wrapped-peak-dot" style="--x:${peakSpot.toFixed(2)}%" aria-hidden="true"></span>
        </div>
        <p ${beatEl(900, 'up', 'wrapped-caption')}>مصروف كل يوم في الشهر</p>
      `));
    }

    /* ٤) اللي فضل معاك — دايرة النسبة والدخل والمصروف */
    const ratioTop = Math.max(income, expenses, 1);
    const ratioRows = `${income > 0 ? `<div class="wrapped-ratio-row"><div class="wrapped-ratio-head"><span>دخل</span><b>${escapeHTML(money(income))}</b></div><span class="wrapped-ratio-track"><i class="wrapped-ratio-fill" style="--w:${wrappedScale(Math.max(4, (income / ratioTop) * 100))};--d:560;--cat:var(--chart-2)"></i></span></div>` : ''}${expenses > 0 ? `<div class="wrapped-ratio-row"><div class="wrapped-ratio-head"><span>مصروف</span><b>${escapeHTML(money(expenses))}</b></div><span class="wrapped-ratio-track"><i class="wrapped-ratio-fill" style="--w:${wrappedScale(Math.max(4, (expenses / ratioTop) * 100))};--d:700;--cat:var(--chart-4)"></i></span></div>` : ''}`;
    const keptNote = income <= 0
      ? 'مفيش دخل مسجّل الشهر ده'
      : expenses <= 0 ? 'مفيش مصروفات مسجّلة الشهر ده'
      : savedRate > 0 ? `سيبت ${wrappedPct(savedRate)} من دخلك` : net === 0 ? 'قفلت الشهر على القد بالظبط' : 'المصروف زاد عن الدخل';
    const ring = income > 0 ? `<div ${beatEl(420, 'up', 'wrapped-donut')} aria-hidden="true"><svg viewBox="0 0 80 80"><circle class="ring-track" cx="40" cy="40" r="32"></circle><circle class="ring-fill" cx="40" cy="40" r="32" style="--p:${wrappedScale(Math.min(100, Math.abs(savedRate)))}"></circle></svg><span class="wrapped-donut-num"><b data-count-plain="${Math.abs(savedRate)}" data-suffix="%">${Math.abs(savedRate)}%</b><small>${net >= 0 ? 'فضل من دخلك' : 'زيادة في المصروف'}</small></span></div>` : '';
    slides.push(wrappedSlide(slides.length, '', `
      <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>🪙</span></div>
      <p ${beatEl(120, '', 'wrapped-kicker')}>${income > 0 ? 'اللي فضل معاك' : 'صافي الشهر'}</p>
      <b ${beatEl(200, 'pop', 'wrapped-figure')} data-count="${Math.round(net)}" data-sign="1">${wrappedAmount(net, { sign: true })}</b>
      <p ${beatEl(340, 'up', 'wrapped-sub')}>${keptNote}</p>
      ${ring}
      <div ${beatEl(520, 'up', 'wrapped-ratio')}>${ratioRows}</div>
    `));

    /* ٥) أكبر حركة في الشهر */
    if (biggest) {
      const biggestValue = toEGP(biggest.amount, biggest.currency, state().rates);
      const biggestNote = [formatDate(biggest.date), biggestCategory].filter(Boolean).join(' · ');
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>💳</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>أكبر حركة في الشهر</p>
        <h3 ${beatEl(200, 'left', 'wrapped-month')}>${escapeHTML(biggest.desc || 'حركة من غير وصف')}</h3>
        <b ${beatEl(280, 'pop', 'wrapped-figure')} data-count="${Math.round(biggestValue)}">${wrappedAmount(biggestValue)}</b>
        ${biggestNote ? `<div ${beatEl(470, 'up', 'wrapped-badge')}><b>${escapeHTML(biggestNote)}</b></div>` : ''}
        ${expenses > 0 ? `<p ${beatEl(600, 'up', 'wrapped-sub')}>لوحدها ${wrappedPct(Math.round((biggestValue / expenses) * 100))} من مصروف الشهر</p>` : ''}
      `));
    }

    /* ٦) الأيام اللي صرف فيها ومتوسط اليوم الواحد */
    if (spendingDays > 0) {
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>🗓️</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>الأيام اللي صرفت فيها</p>
        <b ${beatEl(200, 'pop', 'wrapped-figure')}><span data-count-plain="${spendingDays}">${wrappedDigits.format(spendingDays)}</span><span class="wrapped-unit">يوم</span></b>
        <div ${beatEl(430, 'up', 'wrapped-badge')}><b data-count-plain="${daysInMonth - spendingDays}" data-suffix=" يوم">${wrappedDigits.format(daysInMonth - spendingDays)} يوم</b><span>من غير صرف</span></div>
        <p ${beatEl(560, 'up', 'wrapped-sub')}>متوسط اليوم اللي صرفت فيه ${escapeHTML(money(spendingAverage))} — والمتوسط على الشهر كله ${escapeHTML(money(dailyAverage))}.</p>
        <div ${beatEl(700, 'up', 'wrapped-meter')} aria-hidden="true"><i style="--w:${wrappedScale((spendingDays / daysInMonth) * 100)}"></i></div>
      `));
    }

    /* ٧) أكتر فئة اتكررت */
    if (mostRepeated) {
      const repeatAverage = mostRepeated.count > 0 ? Math.round(mostRepeated.amount / mostRepeated.count) : 0;
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>${escapeHTML(mostRepeated.icon || '🔁')}</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>أكتر فئة اتكررت</p>
        <h3 ${beatEl(200, 'left', 'wrapped-month')}>${escapeHTML(mostRepeated.name)}</h3>
        <b ${beatEl(280, 'pop', 'wrapped-figure')}><span data-count-plain="${mostRepeated.count}">${wrappedDigits.format(mostRepeated.count)}</span><span class="wrapped-unit">مرة</span></b>
        <div ${beatEl(470, 'up', 'wrapped-badge')}><b>${escapeHTML(money(repeatAverage))}</b><span>متوسط الحركة</span></div>
        <p ${beatEl(600, 'up', 'wrapped-sub')}>مجموعها ${escapeHTML(money(mostRepeated.amount))} في الشهر.</p>
      `));
    }

    /* ٨) مقارنة بالشهر اللي فات — بس لو فيه أرقام للشهر اللي فات */
    if (previousExpenses > 0 && expenses > 0) {
      const difference = expenses - previousExpenses;
      const differenceRate = Math.round((Math.abs(difference) / previousExpenses) * 100);
      const compareTop = Math.max(expenses, previousExpenses, 1);
      const compareRows = `<div class="wrapped-ratio-row"><div class="wrapped-ratio-head"><span>${escapeHTML(monthName)}</span><b>${escapeHTML(money(expenses))}</b></div><span class="wrapped-ratio-track"><i class="wrapped-ratio-fill" style="--w:${wrappedScale((expenses / compareTop) * 100)};--d:640;--cat:var(--chart-4)"></i></span></div><div class="wrapped-ratio-row"><div class="wrapped-ratio-head"><span>${escapeHTML(formatMonth(previousMonth))}</span><b>${escapeHTML(money(previousExpenses))}</b></div><span class="wrapped-ratio-track"><i class="wrapped-ratio-fill" style="--w:${wrappedScale((previousExpenses / compareTop) * 100)};--d:760;--cat:var(--chart-3)"></i></span></div>`;
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>⚖️</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>مقارنة بالشهر اللي فات</p>
        <b ${beatEl(200, 'pop', 'wrapped-figure')} data-count="${Math.round(difference)}" data-sign="1">${wrappedAmount(difference, { sign: true })}</b>
        <div ${beatEl(430, 'up', 'wrapped-badge')}><b data-count-plain="${differenceRate}" data-suffix="%">${differenceRate}%</b><span>${difference > 0 ? 'زيادة عن اللي قبله' : difference < 0 ? 'أقل من اللي قبله' : 'نفس الشهر اللي قبله'}</span></div>
        <div ${beatEl(560, 'up', 'wrapped-ratio')}>${compareRows}</div>
      `));
    }

    /* ٩) السطر اللي يختم الحكاية + الأرقام الصغيرة + الاحتفال */
    let landingLine = '';
    if (expenses <= 0) landingLine = 'الشهر ده دخل من غير مصروفات مسجّلة، فاللقطة دي نص الحكاية.';
    else if (income <= 0) landingLine = 'الشهر ده كان كله صرف، والأرقام دي بتخلي اللي جاي أهدى.';
    else if (net > 0 && savedRate >= 30) landingLine = `شهر كامل وانت ماسك فلوسك، سيبت ${wrappedPct(savedRate)} من اللي دخل.`;
    else if (net > 0) landingLine = `قفلت الشهر وفضل في إيدك ${money(net)}، مش بطال خالص.`;
    else if (net === 0) landingLine = 'الشهر طلع على القد بالظبط، ولا جنيه زيادة ولا ناقص.';
    else landingLine = 'الشهر كان تقيل شوية، بس بقيت عارف فلوسك راحت فين، وده نص الطريق.';
    const statRow = (label, value, note = '', delay = 0) => `<div ${beatEl(delay, '', 'wrapped-stat')}><span>${escapeHTML(label)}</span><div class="wrapped-stat-copy"><strong>${escapeHTML(value)}</strong>${note ? `<small>${escapeHTML(note)}</small>` : ''}</div></div>`;
    const stats = [
      statRow('عدد الحركات', countLabel(transactions.length), '', 420),
      biggest ? statRow('أكبر حركة', biggest.desc || 'حركة من غير وصف', money(toEGP(biggest.amount, biggest.currency, state().rates)), 540) : '',
      topCategory ? statRow('أكبر فئة', topCategory.name, money(topCategory.amount), 660) : '',
    ].join('');
    const confettiColors = ['--chart-1', '--chart-3', '--chart-4', '--chart-5', '--chart-2'];
    const confetti = [[-96, 118, -140], [88, 132, 120], [-58, 156, 200], [122, 96, -90], [-132, 78, 60], [46, 168, -170], [-18, 190, 130], [148, 150, 210], [-108, 172, -60], [70, 196, 90], [-146, 140, 150], [16, 130, -210]]
      .map(([x, y, r], index) => `<i style="--x:${x}px;--y:${y}px;--r:${r}deg;--t:${300 + index * 40}ms;--c:var(${confettiColors[index % confettiColors.length]})"></i>`).join('');
    slides.push(wrappedSlide(slides.length, 'wrapped-final', `
      <div class="wrapped-confetti" aria-hidden="true">${confetti}</div>
      <span ${beatEl(60, '', 'wrapped-chip')}>${escapeHTML(monthName)}</span>
      <p ${beatEl(140, 'up', 'wrapped-line')}>${landingLine}</p>
      <div class="wrapped-stats">${stats}</div>
      <p ${beatEl(820, 'up', 'wrapped-sign')}>فلوسي · كل جنيه له خطة</p>
    `));

    return slides;
  }

