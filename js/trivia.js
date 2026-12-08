// IKEA product trivia shown when you fall from the sky. Answer right to get back in the action.
(function (SR) {
  const Q = [
    { p: 'billy', q: 'The BILLY bookcase is named after…', a: ['An IKEA co-worker', 'A Swedish lake', 'A famous footballer', 'A goat from Småland'], c: 0,
      f: 'BILLY was named after <b>Billy Liljedahl</b>, an IKEA co-worker. It was designed by Gillis Lundgren.' },
    { p: 'billy', q: 'In which year was the BILLY bookcase introduced?', a: ['1965', '1979', '1988', '1997'], c: 1,
      f: 'BILLY arrived in <b>1979</b> and has been a living-room favourite ever since.' },
    { p: 'poang', q: 'Before it was called POÄNG, this armchair launched in 1976 under which name?', a: ['POEM', 'PANG', 'PLUFF', 'PELLE'], c: 0,
      f: 'Designed by Noboru Nakamura, the chair was called <b>POEM</b> until it was renamed POÄNG in 1992.' },
    { p: 'lack', q: 'How wide is the top of the classic LACK side table?', a: ['45 cm', '55 cm', '65 cm', '75 cm'], c: 1,
      f: 'The classic LACK side table measures <b>55 × 55 cm</b>.' },
    { p: 'lack', q: 'Flat-packs began in the 1950s when a co-worker took the legs off a table to…', a: ['Fit it in a car', 'Turn it into a stool', 'Paint it faster', 'Use it as a sled'], c: 0,
      f: 'Gillis Lundgren removed the legs of a table so it would <b>fit in his car</b>, sparking the flat-pack idea.' },
    { p: 'kallax', q: 'In 2014, KALLAX replaced which popular shelving series?', a: ['EXPEDIT', 'IVAR', 'HEMNES', 'BESTÅ'], c: 0,
      f: 'KALLAX took over from <b>EXPEDIT</b> in 2014, keeping the iconic cube look.' },
    { p: 'kallax', q: 'How many cubes does a 2×2 KALLAX shelving unit have?', a: ['2', '4', '6', '8'], c: 1,
      f: '2 × 2 = <b>4 cubes</b>, perfect for boxes, books and plants.' },
    { p: 'frakta', q: 'What colour is the classic FRAKTA bag?', a: ['Red', 'Green', 'Blue', 'Orange'], c: 2,
      f: 'The <b>blue</b> FRAKTA bag is one of IKEA’s most recognisable products.' },
    { p: 'malm', q: 'What does the MALM series mostly include?', a: ['Garden tools', 'Bedroom furniture like beds and chests of drawers', 'Kitchen knives', 'Children’s toys'], c: 1,
      f: 'MALM is a <b>bedroom series</b> with clean lines: beds, chests of drawers and more.' },
    { p: 'meatballs', q: 'What are IKEA’s KÖTTBULLAR classically served with?', a: ['Lingonberry jam, potatoes & cream sauce', 'Ketchup & fries', 'Rice & soy sauce', 'Pasta & pesto'], c: 0,
      f: 'Swedish meatballs come with <b>mashed potatoes, cream sauce and lingonberry jam</b>.' },
    { p: 'blahaj', q: 'What kind of animal is the BLÅHAJ soft toy?', a: ['A whale', 'A dolphin', 'A shark', 'A seal'], c: 2,
      f: 'BLÅHAJ means <b>“blue shark”</b> in Swedish. (Yes, the ones trying to bump you!)' },
    { p: 'fado', q: 'What kind of product is FADO?', a: ['A sofa', 'A table lamp', 'A rug', 'A frying pan'], c: 1,
      f: 'FADO is a globe-shaped <b>table lamp</b> that spreads a soft, cosy light.' },
    { p: 'ikea', q: 'What do the letters I-K-E-A stand for?', a: ['Ingvar Kamprad Elmtaryd Agunnaryd', 'Interior Kitchen Elegance Abroad', 'Ikea Kompani Eksport AB', 'It Keeps Everything Assembled'], c: 0,
      f: '<b>Ingvar Kamprad</b>’s initials plus <b>Elmtaryd</b>, the farm he grew up on, and <b>Agunnaryd</b>, his home village.' },
    { p: 'ikea', q: 'In which year was IKEA founded?', a: ['1926', '1943', '1958', '1971'], c: 1,
      f: 'Ingvar Kamprad founded IKEA in <b>1943</b>, when he was just 17.' },
    { p: 'ikea', q: 'Where did the very first IKEA store open in 1958?', a: ['Stockholm', 'Älmhult', 'Gothenburg', 'Malmö'], c: 1,
      f: 'The first IKEA store opened in <b>Älmhult</b>, in Småland, Sweden.' },
    { p: 'ikea', q: 'What is the children’s play area in many IKEA stores called?', a: ['Småland', 'Lekland', 'Barnvik', 'Hejhej'], c: 0,
      f: 'Kids get dropped off at <b>Småland</b>, named after the province where IKEA was born.' },
    { p: 'ikea', q: 'Which little tool comes with many flat-pack products?', a: ['A torque wrench', 'An Allen key', 'A soldering iron', 'A spirit level'], c: 1,
      f: 'The trusty <b>Allen key</b> (hex key) has built millions of homes.' },
    { p: 'ikea', q: 'IKEA rugs are often named after places in…', a: ['Denmark', 'Japan', 'Italy', 'Brazil'], c: 0,
      f: 'IKEA names follow a system: rugs are often named after places in <b>Denmark</b>.' },
    { p: 'ikea', q: 'What colours are in the IKEA logo?', a: ['Red & white', 'Blue & yellow', 'Green & black', 'Orange & purple'], c: 1,
      f: '<b>Blue and yellow</b>, the colours of the Swedish flag.' },
    { p: 'ikea', q: 'What does “Hej” mean in Swedish?', a: ['Goodbye', 'Thank you', 'Hello', 'Sorry'], c: 2,
      f: '<b>Hej!</b> It’s how IKEA says hello all over the world.' },
  ];
  const NAMES = { ikea: 'IKEA', blahaj: 'BLÅHAJ' };

  let deck = [], state = null;
  const $ = id => document.getElementById(id);

  function draw() {
    if (!deck.length) deck = Q.slice().sort(() => Math.random() - 0.5);
    return deck.pop();
  }

  // opts: { thumbs, lives, onAnswer(correct) -> livesLeft, onContinue(correct) }
  function ask(opts) {
    const q = draw();
    const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
    state = { q, order, opts, answered: false, correct: false };
    $('tqImg').src = opts.thumbs[q.p] || opts.thumbs.ikea;
    $('tqName').textContent = (SR.Models.BY_ID[q.p] || {}).name || NAMES[q.p] || '';
    $('tqText').textContent = q.q;
    $('tqFact').innerHTML = '';
    $('tqNext').classList.add('hidden');
    const box = $('tqOpts'); box.innerHTML = '';
    order.forEach((ai, i) => {
      const b = document.createElement('button');
      b.className = 'opt'; b.innerHTML = `<span class="k">${i + 1}</span><span></span>`;
      b.lastChild.textContent = q.a[ai];
      b.onclick = () => answer(i);
      box.appendChild(b);
    });
    renderLives(opts.lives);
  }

  function renderLives(n) {
    $('tqLives').textContent = `Lives: ${'●'.repeat(Math.max(0, n))}${'○'.repeat(Math.max(0, 3 - n))}`;
  }

  function answer(i) {
    if (!state || state.answered) return;
    const { q, order, opts } = state;
    state.answered = true;
    state.correct = order[i] === q.c;
    const btns = $('tqOpts').children;
    for (let k = 0; k < btns.length; k++) {
      btns[k].disabled = true;
      if (order[k] === q.c) btns[k].classList.add('right');
      else if (k === i) btns[k].classList.add('wrong');
    }
    const left = opts.onAnswer(state.correct);
    renderLives(left);
    $('tqFact').innerHTML = (state.correct ? '✅ Correct! ' : '❌ Not quite. ') + q.f;
    const next = $('tqNext');
    next.textContent = state.correct ? 'Back to the sky! ☁️' : left > 0 ? 'Try another question' : 'See results';
    next.classList.remove('hidden');
    next.focus();
    next.onclick = cont;
  }

  function cont() {
    if (!state || !state.answered) return;
    const s = state; state = null;
    s.opts.onContinue(s.correct);
  }

  SR.Trivia = {
    ask,
    key(e) {
      if (!state) return false;
      if (!state.answered && /^Digit[1-4]$|^Numpad[1-4]$/.test(e.code)) { answer(+e.code.slice(-1) - 1); return true; }
      if (state.answered && (e.code === 'Enter' || e.code === 'Space')) { cont(); return true; }
      return false;
    },
  };
})(window.SR = window.SR || {});
