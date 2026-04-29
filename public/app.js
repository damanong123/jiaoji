const DB_NAME = 'TeacherExamDB';
const DB_VERSION = 1;
const JIAOJI_STORE = 'jiaoji_questions';
const MATH_STORE = 'math_questions';
const SIGNIN_STORE = 'signin_records';

let db = null;
let currentSubject = 'jiaoji';
let currentExamQuestions = [];
let alarmInterval = null;
let waterInterval = null;

const initDB = () => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };
    
    request.onupgradeneeded = (event) => {
      const database = event.target.result;
      
      if (!database.objectStoreNames.contains(JIAOJI_STORE)) {
        const jiaojiStore = database.createObjectStore(JIAOJI_STORE, { keyPath: 'id', autoIncrement: true });
        jiaojiStore.createIndex('pdfName', 'pdfName', { unique: false });
      }
      
      if (!database.objectStoreNames.contains(MATH_STORE)) {
        const mathStore = database.createObjectStore(MATH_STORE, { keyPath: 'id', autoIncrement: true });
        mathStore.createIndex('pdfName', 'pdfName', { unique: false });
      }
      
      if (!database.objectStoreNames.contains(SIGNIN_STORE)) {
        const signinStore = database.createObjectStore(SIGNIN_STORE, { keyPath: 'date' });
      }
    };
  });
};

const addQuestion = (storeName, question) => {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([storeName], 'readwrite');
    const store = transaction.objectStore(storeName);
    const request = store.add(question);
    
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const getAllQuestions = (storeName) => {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([storeName], 'readonly');
    const store = transaction.objectStore(storeName);
    const request = store.getAll();
    
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const getQuestionsByPdf = (storeName, pdfNames) => {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([storeName], 'readonly');
    const store = transaction.objectStore(storeName);
    const request = store.getAll();
    
    request.onsuccess = () => {
      const allQuestions = request.result;
      const filteredQuestions = allQuestions.filter(q => pdfNames.includes(q.pdfName));
      resolve(filteredQuestions);
    };
    request.onerror = () => reject(request.error);
  });
};

const clearStore = (storeName) => {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([storeName], 'readwrite');
    const store = transaction.objectStore(storeName);
    const request = store.clear();
    
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
};

const addSigninRecord = (date) => {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([SIGNIN_STORE], 'readwrite');
    const store = transaction.objectStore(SIGNIN_STORE);
    const request = store.put({ date: date, timestamp: Date.now() });
    
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
};

const getSigninRecords = () => {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([SIGNIN_STORE], 'readonly');
    const store = transaction.objectStore(SIGNIN_STORE);
    const request = store.getAll();
    
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const navigateTo = (page) => {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  
  const pageElement = document.getElementById(`${page}-page`);
  const btnElement = document.querySelector(`.nav-btn[data-page="${page}"]`);
  
  if (pageElement) pageElement.classList.add('active');
  if (btnElement) btnElement.classList.add('active');
};

const switchTab = (subject, tab) => {
  const tabBtns = document.querySelectorAll(`#${subject}-page .tab-btn`);
  const tabContents = document.querySelectorAll(`#${subject}-page .tab-content`);
  
  tabBtns.forEach(btn => btn.classList.remove('active'));
  tabContents.forEach(content => content.classList.remove('active'));
  
  const activeBtn = document.querySelector(`#${subject}-page .tab-btn[data-tab="${tab}"]`);
  const activeContent = document.getElementById(`${subject}-${tab}`);
  
  if (activeBtn) activeBtn.classList.add('active');
  if (activeContent) activeContent.classList.add('active');
};

const fetchPDFList = async () => {
  try {
    const response = await fetch('/api/pdfs');
    const data = await response.json();
    return data.success ? data.files : [];
  } catch (error) {
    console.error('获取PDF列表失败:', error);
    return [];
  }
};

const fetchPDFContent = async (filename) => {
  try {
    const response = await fetch(`/api/pdfs/${encodeURIComponent(filename)}/content`);
    const data = await response.json();
    return data.success ? data : null;
  } catch (error) {
    console.error('获取PDF内容失败:', error);
    return null;
  }
};

const renderPDFList = async (subject) => {
  const pdfList = document.getElementById(`${subject}-pdf-list`);
  const pdfSelect = document.getElementById(`${subject}-pdf-select`);
  
  if (!pdfList || !pdfSelect) return;
  
  const files = await fetchPDFList();
  
  if (files.length === 0) {
    pdfList.innerHTML = '<p class="loading">暂无PDF文件，请先将PDF文件放入 pdfs 目录</p>';
    pdfSelect.innerHTML = '<p class="loading">暂无PDF文件</p>';
    return;
  }
  
  pdfList.innerHTML = files.map(file => `
    <div class="pdf-item">
      <div class="pdf-item-info">
        <div class="pdf-icon">📄</div>
        <div class="pdf-details">
          <h4>${file.name}</h4>
          <p>${(file.size / 1024 / 1024).toFixed(2)} MB</p>
        </div>
      </div>
      <div class="pdf-actions">
        <button class="btn btn-secondary" onclick="openPDF('${file.path}', '${file.name}')">查看</button>
        <button class="btn btn-primary" onclick="importQuestions('${subject}', '${file.name}')">导入题目</button>
      </div>
    </div>
  `).join('');
  
  pdfSelect.innerHTML = files.map(file => `
    <label class="pdf-select-item">
      <input type="checkbox" value="${file.name}" class="pdf-checkbox">
      <span>${file.name}</span>
    </label>
  `).join('');
};

const openPDF = (path, name) => {
  const modal = document.getElementById('pdf-modal');
  const viewer = document.getElementById('pdf-viewer');
  const title = document.getElementById('pdf-modal-title');
  
  title.textContent = name;
  viewer.src = path;
  modal.classList.add('active');
};

const closePDFModal = () => {
  const modal = document.getElementById('pdf-modal');
  const viewer = document.getElementById('pdf-viewer');
  
  viewer.src = '';
  modal.classList.remove('active');
};

const parseQuestionsFromText = (text, pdfName) => {
  const questions = [];
  const lines = text.split('\n');
  let currentQuestion = null;
  let questionNumber = 1;
  
  const questionPattern = /^(\d+)[\.、．]\s*(.*)/;
  const optionPattern = /^([A-D])[\.、．]\s*(.*)/;
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    if (!line) continue;
    
    const questionMatch = line.match(questionPattern);
    if (questionMatch) {
      if (currentQuestion) {
        if (currentQuestion.options.length > 0) {
          questions.push(currentQuestion);
        }
      }
      
      currentQuestion = {
        pdfName: pdfName,
        questionNumber: parseInt(questionMatch[1]),
        text: questionMatch[2],
        options: [],
        answer: null,
        explanation: ''
      };
      questionNumber++;
      continue;
    }
    
    if (currentQuestion) {
      const optionMatch = line.match(optionPattern);
      if (optionMatch) {
        currentQuestion.options.push({
          label: optionMatch[1],
          text: optionMatch[2]
        });
        
        if (optionMatch[2].includes('【答案】') || line.includes('答案：')) {
          const answerMatch = line.match(/[答案答案：:]\s*([A-D])/);
          if (answerMatch) {
            currentQuestion.answer = answerMatch[1];
          }
        }
        continue;
      }
      
      if (line.includes('【答案】') || line.includes('答案：')) {
        const answerMatch = line.match(/[答案答案：:]\s*([A-D])/);
        if (answerMatch) {
          currentQuestion.answer = answerMatch[1];
        }
        continue;
      }
      
      if (line.includes('【解析】') || line.includes('解析：')) {
        currentQuestion.explanation = line.replace(/【解析】|解析：/, '').trim();
        continue;
      }
      
      if (currentQuestion.options.length === 0) {
        currentQuestion.text += ' ' + line;
      }
    }
  }
  
  if (currentQuestion && currentQuestion.options.length > 0) {
    questions.push(currentQuestion);
  }
  
  if (questions.length === 0) {
    for (let i = 0; i < Math.min(20, lines.length); i++) {
      const line = lines[i].trim();
      if (line.length > 10) {
        questions.push({
          pdfName: pdfName,
          questionNumber: i + 1,
          text: line,
          options: [
            { label: 'A', text: '选项A' },
            { label: 'B', text: '选项B' },
            { label: 'C', text: '选项C' },
            { label: 'D', text: '选项D' }
          ],
          answer: 'A',
          explanation: '这是一个示例题目'
        });
      }
    }
  }
  
  return questions;
};

const importQuestions = async (subject, filename) => {
  const storeName = subject === 'jiaoji' ? JIAOJI_STORE : MATH_STORE;
  
  const pdfData = await fetchPDFContent(filename);
  if (!pdfData) {
    alert('无法获取PDF内容');
    return;
  }
  
  const questions = parseQuestionsFromText(pdfData.content, filename);
  
  if (questions.length === 0) {
    alert('未能从PDF中解析出题目，请检查PDF格式');
    return;
  }
  
  for (const question of questions) {
    await addQuestion(storeName, question);
  }
  
  alert(`成功导入 ${questions.length} 道题目`);
};

const shuffleArray = (array) => {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

const generateExam = async (subject) => {
  const storeName = subject === 'jiaoji' ? JIAOJI_STORE : MATH_STORE;
  const countSelect = document.getElementById(`${subject}-question-count`);
  const checkboxes = document.querySelectorAll(`#${subject}-pdf-select .pdf-checkbox:checked`);
  
  const questionCount = parseInt(countSelect.value);
  const selectedPdfs = Array.from(checkboxes).map(cb => cb.value);
  
  if (selectedPdfs.length === 0) {
    alert('请至少选择一个PDF文件');
    return;
  }
  
  let questions = await getQuestionsByPdf(storeName, selectedPdfs);
  
  if (questions.length === 0) {
    alert('所选PDF文件中没有导入的题目，请先导入题目');
    return;
  }
  
  questions = shuffleArray(questions);
  currentExamQuestions = questions.slice(0, Math.min(questionCount, questions.length));
  
  renderExam(subject);
};

const renderExam = (subject) => {
  const examArea = document.getElementById(`${subject}-exam-area`);
  const resultArea = document.getElementById(`${subject}-result-area`);
  const questionsContainer = document.getElementById(`${subject}-questions-container`);
  
  examArea.classList.remove('hidden');
  resultArea.classList.add('hidden');
  
  questionsContainer.innerHTML = currentExamQuestions.map((q, index) => `
    <div class="question-card" data-question-id="${q.id}">
      <div class="question-header">
        <span class="question-number">${index + 1}</span>
      </div>
      <p class="question-text">${escapeHtml(q.text)}</p>
      <div class="question-options">
        ${q.options.map(opt => `
          <label class="option-item">
            <input type="radio" name="question-${q.id}" value="${opt.label}">
            <span class="option-label">${opt.label}.</span>
            <span>${escapeHtml(opt.text)}</span>
          </label>
        `).join('')}
      </div>
    </div>
  `).join('');
  
  document.querySelectorAll('.option-item').forEach(item => {
    item.addEventListener('click', function() {
      const radio = this.querySelector('input[type="radio"]');
      radio.checked = true;
      
      const questionCard = this.closest('.question-card');
      questionCard.querySelectorAll('.option-item').forEach(opt => {
        opt.classList.remove('selected');
      });
      this.classList.add('selected');
    });
  });
};

const escapeHtml = (text) => {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
};

const submitExam = (subject) => {
  const examArea = document.getElementById(`${subject}-exam-area`);
  const resultArea = document.getElementById(`${subject}-result-area`);
  const resultContainer = document.getElementById(`${subject}-result-container`);
  const scoreElement = document.getElementById(`${subject}-score`);
  
  let correctCount = 0;
  const results = [];
  
  currentExamQuestions.forEach((q, index) => {
    const selectedOption = document.querySelector(`input[name="question-${q.id}"]:checked`);
    const userAnswer = selectedOption ? selectedOption.value : null;
    const isCorrect = userAnswer === q.answer;
    
    if (isCorrect) correctCount++;
    
    results.push({
      question: q,
      userAnswer: userAnswer,
      isCorrect: isCorrect,
      index: index + 1
    });
  });
  
  const score = Math.round((correctCount / currentExamQuestions.length) * 100);
  const isPass = score >= 60;
  
  scoreElement.textContent = `${score}分`;
  scoreElement.className = 'score ' + (isPass ? 'pass' : 'fail');
  
  resultContainer.innerHTML = results.map(r => `
    <div class="result-card ${r.isCorrect ? 'correct' : 'wrong'}">
      <div class="result-status ${r.isCorrect ? 'correct' : 'wrong'}">
        <span>${r.isCorrect ? '✓ 正确' : '✗ 错误'}</span>
      </div>
      <div class="question-header">
        <span class="question-number">${r.index}</span>
      </div>
      <p class="question-text">${escapeHtml(r.question.text)}</p>
      <div class="question-options">
        ${r.question.options.map(opt => `
          <div class="option-item ${opt.label === r.userAnswer ? 'selected' : ''} ${opt.label === r.question.answer ? 'selected' : ''}">
            <span class="option-label">${opt.label}.</span>
            <span>${escapeHtml(opt.text)}</span>
          </div>
        `).join('')}
      </div>
      <div class="answer-section">
        <div class="answer-row">
          <span class="answer-label">你的答案：</span>
          <span class="user-answer ${r.isCorrect ? 'correct' : ''}">${r.userAnswer || '未作答'}</span>
        </div>
        <div class="answer-row">
          <span class="answer-label">正确答案：</span>
          <span class="correct-answer">${r.question.answer}</span>
        </div>
        ${r.question.explanation ? `
          <div class="explanation">
            <strong>解析：</strong>${escapeHtml(r.question.explanation)}
          </div>
        ` : ''}
      </div>
    </div>
  `).join('');
  
  examArea.classList.add('hidden');
  resultArea.classList.remove('hidden');
};

const retakeExam = (subject) => {
  const examArea = document.getElementById(`${subject}-exam-area`);
  const resultArea = document.getElementById(`${subject}-result-area`);
  
  examArea.classList.add('hidden');
  resultArea.classList.add('hidden');
  currentExamQuestions = [];
};

let currentYear = new Date().getFullYear();
let currentMonth = new Date().getMonth();

const formatDate = (year, month, day) => {
  const m = String(month + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
};

const renderCalendar = async () => {
  const monthYear = document.getElementById('current-month-year');
  const calendarDays = document.getElementById('calendar-days');
  const signinRecords = await getSigninRecords();
  const signinDates = new Set(signinRecords.map(r => r.date));
  
  const monthNames = ['一月', '二月', '三月', '四月', '五月', '六月', 
                      '七月', '八月', '九月', '十月', '十一月', '十二月'];
  
  monthYear.textContent = `${currentYear}年 ${monthNames[currentMonth]}`;
  
  const firstDay = new Date(currentYear, currentMonth, 1);
  const lastDay = new Date(currentYear, currentMonth + 1, 0);
  const startDayOfWeek = firstDay.getDay();
  const daysInMonth = lastDay.getDate();
  
  const today = new Date();
  const todayStr = formatDate(today.getFullYear(), today.getMonth(), today.getDate());
  
  let html = '';
  
  const prevMonthLastDay = new Date(currentYear, currentMonth, 0).getDate();
  for (let i = startDayOfWeek - 1; i >= 0; i--) {
    html += `<div class="calendar-day other-month">${prevMonthLastDay - i}</div>`;
  }
  
  let consecutiveDays = 0;
  const checkDate = new Date(today);
  
  for (let i = 0; i < 10; i++) {
    const dateStr = formatDate(checkDate.getFullYear(), checkDate.getMonth(), checkDate.getDate());
    if (signinDates.has(dateStr)) {
      consecutiveDays++;
    } else if (dateStr === todayStr) {
      continue;
    } else {
      break;
    }
    checkDate.setDate(checkDate.getDate() - 1);
  }
  
  const currentStreak = document.getElementById('current-streak');
  currentStreak.textContent = `${consecutiveDays} 天`;
  
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = formatDate(currentYear, currentMonth, day);
    const isSigned = signinDates.has(dateStr);
    const isToday = dateStr === todayStr;
    
    let classes = 'calendar-day';
    if (isToday) classes += ' today';
    if (isSigned) classes += ' signed';
    
    let rewardBadge = '';
    if (isSigned && consecutiveDays >= 10) {
      rewardBadge = '<span class="reward-badge">🎁</span>';
    }
    
    html += `<div class="${classes}" data-date="${dateStr}">${day}${rewardBadge}</div>`;
  }
  
  const totalDays = startDayOfWeek + daysInMonth;
  const remainingDays = 7 - (totalDays % 7 === 0 ? 7 : totalDays % 7);
  for (let day = 1; day <= remainingDays; day++) {
    html += `<div class="calendar-day other-month">${day}</div>`;
  }
  
  calendarDays.innerHTML = html;
  
  updateSigninButton(signinDates.has(todayStr));
};

const updateSigninButton = (hasSigned) => {
  const signinBtn = document.getElementById('signin-btn');
  
  if (hasSigned) {
    signinBtn.textContent = '今日已签到';
    signinBtn.disabled = true;
    signinBtn.classList.remove('btn-primary');
    signinBtn.classList.add('btn-secondary');
  } else {
    signinBtn.textContent = '今日签到';
    signinBtn.disabled = false;
    signinBtn.classList.add('btn-primary');
    signinBtn.classList.remove('btn-secondary');
  }
};

const signin = async () => {
  const today = new Date();
  const todayStr = formatDate(today.getFullYear(), today.getMonth(), today.getDate());
  
  await addSigninRecord(todayStr);
  await renderCalendar();
  
  const signinRecords = await getSigninRecords();
  const checkDate = new Date(today);
  let consecutiveDays = 0;
  
  for (let i = 0; i < 10; i++) {
    const dateStr = formatDate(checkDate.getFullYear(), checkDate.getMonth(), checkDate.getDate());
    if (signinRecords.some(r => r.date === dateStr)) {
      consecutiveDays++;
    } else {
      break;
    }
    checkDate.setDate(checkDate.getDate() - 1);
  }
  
  if (consecutiveDays >= 10) {
    alert('🎉 恭喜！你已经连续签到10天了！获得神秘奖励！');
  } else {
    alert(`✅ 签到成功！已连续签到 ${consecutiveDays} 天`);
  }
};

const prevMonth = () => {
  currentMonth--;
  if (currentMonth < 0) {
    currentMonth = 11;
    currentYear--;
  }
  renderCalendar();
};

const nextMonth = () => {
  currentMonth++;
  if (currentMonth > 11) {
    currentMonth = 0;
    currentYear++;
  }
  renderCalendar();
};

const alarmState = {
  waterEnabled: true,
  waterInterval: 60,
  lunchEnabled: true,
  studyEnabled: true,
  isRunning: false
};

const updateAlarmStatus = () => {
  const statusList = document.getElementById('alarm-status-list');
  
  if (!alarmState.isRunning) {
    statusList.innerHTML = '<p class="inactive">闹钟未启动</p>';
    return;
  }
  
  const now = new Date();
  let html = '';
  
  if (alarmState.waterEnabled) {
    const nextWaterTime = new Date(now.getTime() + alarmState.waterInterval * 60 * 1000);
    html += `<div class="alarm-status-item active">
      💧 喝水提醒 - 下次提醒: ${formatTime(nextWaterTime)}
    </div>`;
  }
  
  if (alarmState.lunchEnabled) {
    const lunchTime = new Date();
    lunchTime.setHours(11, 0, 0, 0);
    if (lunchTime <= now) {
      lunchTime.setDate(lunchTime.getDate() + 1);
    }
    html += `<div class="alarm-status-item active">
      🍽️ 午饭提醒 - ${lunchTime > now ? '今日' : '明日'} 11:00
    </div>`;
  }
  
  if (alarmState.studyEnabled) {
    const studyTime = new Date();
    studyTime.setHours(13, 30, 0, 0);
    if (studyTime <= now) {
      studyTime.setDate(studyTime.getDate() + 1);
    }
    html += `<div class="alarm-status-item active">
      📚 学习提醒 - ${studyTime > now ? '今日' : '明日'} 13:30
    </div>`;
  }
  
  statusList.innerHTML = html || '<p class="inactive">无激活的提醒</p>';
};

const formatTime = (date) => {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
};

const startAlarm = () => {
  alarmState.waterEnabled = document.getElementById('alarm-water').checked;
  alarmState.waterInterval = parseInt(document.getElementById('water-interval').value) || 60;
  alarmState.lunchEnabled = document.getElementById('alarm-lunch').checked;
  alarmState.studyEnabled = document.getElementById('alarm-study').checked;
  alarmState.isRunning = true;
  
  if (waterInterval) clearInterval(waterInterval);
  if (alarmInterval) clearInterval(alarmInterval);
  
  if (alarmState.waterEnabled) {
    waterInterval = setInterval(() => {
      if (Notification.permission === 'granted') {
        new Notification('💧 喝水提醒', {
          body: '休息一下，喝杯水吧！',
          icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">💧</text></svg>'
        });
      }
      alert('💧 该喝水了！休息一下，喝杯水吧！');
      updateAlarmStatus();
    }, alarmState.waterInterval * 60 * 1000);
  }
  
  alarmInterval = setInterval(() => {
    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    
    if (alarmState.lunchEnabled && currentHour === 11 && currentMinute === 0) {
      if (Notification.permission === 'granted') {
        new Notification('🍽️ 午饭提醒', {
          body: '中午11点了，该吃饭了！',
          icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">🍽️</text></svg>'
        });
      }
      alert('🍽️ 中午11点了！该吃饭了！');
    }
    
    if (alarmState.studyEnabled && currentHour === 13 && currentMinute === 30) {
      if (Notification.permission === 'granted') {
        new Notification('📚 学习提醒', {
          body: '下午1:30了，该开始学习了！',
          icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">📚</text></svg>'
        });
      }
      alert('📚 下午1:30了！该开始学习了！');
    }
    
    updateAlarmStatus();
  }, 60000);
  
  updateAlarmStatus();
  
  if (Notification.permission === 'default') {
    Notification.requestPermission();
  }
  
  alert('闹钟已启动！');
};

const stopAlarm = () => {
  alarmState.isRunning = false;
  
  if (waterInterval) {
    clearInterval(waterInterval);
    waterInterval = null;
  }
  
  if (alarmInterval) {
    clearInterval(alarmInterval);
    alarmInterval = null;
  }
  
  updateAlarmStatus();
  alert('闹钟已停止！');
};

const initEventListeners = () => {
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.page));
  });
  
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const page = btn.closest('.page').id.replace('-page', '');
      switchTab(page, btn.dataset.tab);
    });
  });
  
  document.querySelector('.close-modal').addEventListener('click', closePDFModal);
  document.getElementById('pdf-modal').addEventListener('click', (e) => {
    if (e.target.id === 'pdf-modal') closePDFModal();
  });
  
  document.getElementById('jiaoji-generate-exam').addEventListener('click', () => generateExam('jiaoji'));
  document.getElementById('jiaoji-submit-exam').addEventListener('click', () => submitExam('jiaoji'));
  document.getElementById('jiaoji-retake-exam').addEventListener('click', () => retakeExam('jiaoji'));
  
  document.getElementById('math-generate-exam').addEventListener('click', () => generateExam('math'));
  document.getElementById('math-submit-exam').addEventListener('click', () => submitExam('math'));
  document.getElementById('math-retake-exam').addEventListener('click', () => retakeExam('math'));
  
  document.getElementById('signin-btn').addEventListener('click', signin);
  document.getElementById('prev-month').addEventListener('click', prevMonth);
  document.getElementById('next-month').addEventListener('click', nextMonth);
  
  document.getElementById('start-alarm').addEventListener('click', startAlarm);
  document.getElementById('stop-alarm').addEventListener('click', stopAlarm);
  
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePDFModal();
  });
};

const initApp = async () => {
  await initDB();
  
  initEventListeners();
  
  await renderPDFList('jiaoji');
  await renderPDFList('math');
  
  await renderCalendar();
  
  updateAlarmStatus();
  
  console.log('教师事业编题库系统已初始化完成');
};

document.addEventListener('DOMContentLoaded', initApp);
