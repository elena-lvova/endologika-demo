// Демонстрационный сценарий. В проекте диалоги и клиническое содержание готовят эксперты.
window.SCN = (function () {
  const IMG = {
    intro: 'img/intro.jpg', office: 'img/office.jpg', clues: 'img/clues.jpg', home: 'img/home.jpg',
    pov: 'img/pov.jpg', pov_good: 'img/pov_good.jpg', pov_bad: 'img/pov_bad.jpg'
  };

  const PATIENT = {
    name: 'Андрей Николаевич', meta: '56 лет, инженер-строитель',
    rows: [
      ['Стаж СД 2 типа', '9 лет'],
      ['HbA1c', '8,9 %'],
      ['Глюкоза натощак', '9,6 ммоль/л'],
      ['ИМТ', '31,2 кг/м²'],
      ['Терапия', '2 препарата в таблетках']
    ]
  };

  const NODES = {
    intro: {
      kind: 'video', img: 'intro', label: 'Знакомство с пациентом',
      caption: ['Андрей Николаевич', '56 лет, инженер-строитель'],
      subs: [
        { who: 'thought', text: 'Девять лет с диабетом. Таблетки пью. Почти всегда.' },
        { who: 'thought', text: 'Опять скажет про инсулин. Отец на инсулине закончил: сначала уколы, потом ноги…' },
        { who: 'thought', text: 'Главное — не соглашаться сразу. Скажу, что подумаю.' }
      ]
    },

    // ---------- Ситуация 1: дедуктивный метод ----------
    s1_clues: {
      kind: 'video', img: 'clues', label: 'Ситуация 1. Улики', next: 's1_q1',
      caption: ['Перед приёмом', 'Что лежит на столе?'],
      subs: [
        { who: 'narrator', text: 'Андрей Николаевич принёс дневник самоконтроля и выписку.' },
        { who: 'narrator', text: 'Посмотрите на детали: они расскажут больше, чем пациент скажет вслух.' }
      ]
    },
    s1_q1: {
      kind: 'vote', bg: 'clues', label: 'Голосование: улики', q: 'Какая деталь важнее всего для разговора?',
      opts: [
        { text: 'Пропуски в дневнике самоконтроля', next: 's1_dialog' },
        { text: 'Чек из кондитерской', next: 's1_dialog' },
        { text: 'Новая дырка на ремне', next: 's1_dialog' }
      ],
      sim: [0.55, 0.2, 0.25], single: true
    },
    s1_dialog: {
      kind: 'video', img: 'office', label: 'Ситуация 1. Диалог', next: 's1_q2',
      subs: [
        { who: 'doctor', text: 'Андрей Николаевич, гликированный гемоглобин 8,9 %. На таблетках цели мы не достигаем. Пора обсудить инсулин.' },
        { who: 'patient', text: 'Доктор, давайте ещё таблетку добавим. А я с питанием построже.' },
        { who: 'thought', text: 'Отцу тоже говорили «пора». А потом…' },
        { who: 'patient', text: 'Я подумаю, ладно?' }
      ]
    },
    s1_q2: {
      kind: 'vote', bg: 'office', label: 'Голосование: что сказать', q: 'Что сказать пациенту?',
      opts: [
        { text: 'Хорошо, подумайте. Вернёмся к этому на следующем визите.', next: 's1_endA' },
        { text: 'Вы сказали «тоже». С кем-то из близких было что-то похожее?', next: 's1_endB' },
        { text: 'Чем дольше откладываем, тем выше риск осложнений. Я бы не тянул.', next: 's1_endC' }
      ],
      sim: [0.22, 0.48, 0.3]
    },
    s1_endA: {
      kind: 'video', img: 'home', label: 'Окончание А', next: '@fork', ending: true,
      caption: ['Три месяца спустя', ''],
      subs: [
        { who: 'thought', text: 'Врач сказал — можно подумать. Значит, не так уж срочно.' },
        { who: 'thought', text: 'Дневник… Завтра заполню.' }
      ]
    },
    s1_endB: {
      kind: 'video', img: 'office', label: 'Окончание Б', next: '@fork', ending: true,
      subs: [
        { who: 'patient', text: 'Отец. Он начал колоть инсулин, когда уже ноги отказывали. Я думал, это из-за уколов.' },
        { who: 'doctor', text: 'Понимаю. У него инсулин появился, когда осложнения уже были. Мы говорим о нём сейчас, чтобы до них не дойти.' },
        { who: 'thought', text: 'Об этом я никому не рассказывал.' }
      ]
    },
    s1_endC: {
      kind: 'video', img: 'office', label: 'Окончание В', next: '@fork', ending: true,
      subs: [
        { who: 'patient', text: 'Понял, доктор. Подумаю.' },
        { who: 'thought', text: 'Опять пугают. Схожу к другому врачу — может, он без уколов предложит.' }
      ]
    },

    // ---------- Ситуация 2: от первого лица ----------
    s2_intro: {
      kind: 'video', img: 'pov', pov: true, label: 'Ситуация 2. Вы — врач', next: 's2_q1', time: 120,
      caption: ['Вы — врач', 'Приём идёт третью минуту'],
      subs: [
        { who: 'patient', text: 'Доктор, ну хорошо, допустим, инсулин. А если сахар упадёт? Я же весь день за рулём, на объектах.' },
        { who: 'thought', text: 'Один раз на таблетках уже трясло. Еле до машины дошёл.' }
      ]
    },
    s2_q1: {
      kind: 'vote', bg: 'pov', pov: true, label: 'Ваша реплика', q: 'Что вы скажете?',
      opts: [
        { text: 'Понимаю, вы за рулём, и это важно. Давайте разберём, как подбирается доза и что делать, если сахар снизится.', next: 's2_r1a', trust: 2 },
        { text: 'Не волнуйтесь, при правильном лечении гипогликемий не бывает.', next: 's2_r1b', trust: -2 },
        { text: 'А с вами такое уже случалось? Расскажите.', next: 's2_r1c', trust: 1 }
      ],
      sim: [0.5, 0.15, 0.35]
    },
    s2_r1a: {
      kind: 'video', img: 'pov_good', pov: true, label: 'Ответ пациента', next: 's2_q2', time: 90,
      subs: [
        { who: 'patient', text: 'Ну если начинать с маленькой дозы… И если вы покажете, что делать, — можно попробовать.' }
      ]
    },
    s2_r1b: {
      kind: 'video', img: 'pov_bad', pov: true, label: 'Ответ пациента', next: 's2_q2', time: 60,
      subs: [
        { who: 'patient', text: 'Не бывает? У меня на таблетках было. Вы меня не слышите, доктор.' },
        { who: 'thought', text: 'Ну и зачем я пришёл.' }
      ]
    },
    s2_r1c: {
      kind: 'video', img: 'pov_good', pov: true, label: 'Ответ пациента', next: 's2_q2', time: 120,
      subs: [
        { who: 'patient', text: 'Было. Весной, на объекте. Руки тряслись, еле до машины дошёл. Никому не говорил.' }
      ]
    },
    s2_q2: {
      kind: 'vote', bg: 'pov', pov: true, label: 'Ваше действие', q: 'Пациент вертит в руках шприц-ручку. Что дальше?',
      opts: [
        { text: 'Давайте покажу прямо сейчас — и первую инъекцию вы сделаете при мне.', next: '@s2final', trust: 2 },
        { text: 'В процедурном медсестра всё объяснит, а я выпишу рецепт.', next: '@s2final', trust: -1 }
      ],
      sim: [0.7, 0.3]
    },
    s2_end_good: {
      kind: 'video', img: 'pov_good', pov: true, label: 'Финал приёма', next: '@fork', ending: true, time: 150,
      subs: [
        { who: 'patient', text: 'Ладно, доктор. Показывайте. А если что — я вам позвоню?' },
        { who: 'narrator', text: 'Договорённость: старт инсулина, звонок через три дня, контрольный визит.' }
      ]
    },
    s2_end_bad: {
      kind: 'video', img: 'pov_bad', pov: true, label: 'Финал приёма', next: '@fork', ending: true, time: 60,
      subs: [
        { who: 'patient', text: 'Хорошо… Схожу в процедурный.' },
        { who: 'thought', text: 'Рецепт возьму. А колоть — посмотрим.' }
      ]
    }
  };

  const SITUATIONS = [
    { n: 1, title: '«Скажу, что подумаю»', sub: 'Дедуктивный метод', start: 's1_clues', img: 'clues', ok: true },
    { n: 2, title: '«А если сахар упадёт?»', sub: 'От первого лица', start: 's2_intro', img: 'pov', ok: true, pov: true },
    { n: 3, title: '«Я и так поправился»', sub: 'В полной версии', ok: false },
    { n: 4, title: '«Колоть на работе?»', sub: 'В полной версии', ok: false },
    { n: 5, title: '«Дневник? Всё нормально»', sub: 'В полной версии', ok: false }
  ];

  const FEEDBACK = {
    q2: 'Насколько ситуации похожи на ваших пациентов?',
    q3: 'Какую ситуацию разобрать в следующий раз?',
    q3opts: ['Набор веса', 'Инъекции на работе', 'Самоконтроль', 'Титрация дозы']
  };

  // Демо-данные сезона для сравнения «Другие города»
  const CITIES = [
    { city: 'Казань', n: 34, s1_q2: [18, 56, 26] },
    { city: 'Екатеринбург', n: 31, s1_q2: [26, 42, 32] },
    { city: 'Новосибирск', n: 29, s1_q2: [14, 62, 24] }
  ];

  const DEFAULT_META = {
    mode: 'cinema',
    city: 'Санкт-Петербург',
    venue: 'Конференц-зал',
    date: '2027-03-14',
    lecturer: 'Ирина Сергеевна Петрова',
    regalia: 'д. м. н., профессор кафедры эндокринологии',
    topic: 'Старт инсулинотерапии: барьеры пациента и решения врача'
  };

  const CINEMA_SEQ = [
    { type: 'title' },
    { type: 'video', node: 'intro' },
    { type: 'slide', title: 'Почему пациент говорит «я подумаю»', text: 'Здесь идут слайды лектора. Менеджер загружает их в конструкторе сеанса и ставит между роликами — без сборки в iSpring.' },
    { type: 'menu' },
    { type: 'feedback' },
    { type: 'finale' }
  ];

  const REGIONAL_SEQ = [
    { type: 'title' },
    { type: 'slide', title: 'Клинический случай', text: 'Пациентка 61 года, СД 2 типа 7 лет. Слайды лектора загружаются в конструкторе.' },
    { type: 'poll', q: 'Какую тактику вы выберете?', opts: ['Интенсифицировать таблетированную терапию', 'Начать базальный инсулин', 'Сначала обучение и самоконтроль'] },
    { type: 'slide', title: 'Разбор', text: 'Слайды лектора с обсуждением тактики.' },
    { type: 'poll', q: 'Что чаще всего мешает старту инсулина у ваших пациентов?', opts: ['Страх инъекций', 'Страх гипогликемии', 'Набор веса', 'Отношение близких'] },
    { type: 'feedback' },
    { type: 'finale' }
  ];

  function loadSession() {
    try {
      const s = JSON.parse(localStorage.getItem('endo_session') || 'null');
      if (s && s.seq && s.meta) return s;
    } catch (e) {}
    return { meta: { ...DEFAULT_META }, seq: JSON.parse(JSON.stringify(CINEMA_SEQ)) };
  }
  function saveSession(s) { localStorage.setItem('endo_session', JSON.stringify(s)); }

  return { IMG, PATIENT, NODES, SITUATIONS, FEEDBACK, CITIES, DEFAULT_META, CINEMA_SEQ, REGIONAL_SEQ, loadSession, saveSession };
})();
