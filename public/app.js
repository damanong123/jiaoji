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
  let collectingAnswer = false;
  let collectingExplanation = false;
  
  const questionPattern = /^(\d+)[\.、．]\s*(.*)/;
  const answerStartPattern = /^[【\[]?答案[】\]]?[：:：]/;
  const answerPattern = /[【\[]?答案[】\]]?[：:：]\s*(.*)/;
  const explanationStartPattern = /^[【\[]?解析[】\]]?[：:：]/;
  const explanationPattern = /[【\[]?解析[】\]]?[：:：]\s*(.*)/;
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const rawLine = lines[i];
    
    if (!line && !currentQuestion) continue;
    
    const questionMatch = line.match(questionPattern);
    if (questionMatch && !collectingAnswer && !collectingExplanation) {
      if (currentQuestion) {
        questions.push(currentQuestion);
      }
      
      currentQuestion = {
        pdfName: pdfName,
        questionNumber: parseInt(questionMatch[1]),
        text: questionMatch[2],
        answer: '',
        explanation: ''
      };
      questionNumber++;
      continue;
    }
    
    if (currentQuestion) {
      if (answerStartPattern.test(line)) {
        collectingAnswer = true;
        collectingExplanation = false;
        const answerMatch = line.match(answerPattern);
        if (answerMatch && answerMatch[1]) {
          currentQuestion.answer = answerMatch[1].trim();
        }
        continue;
      }
      
      if (explanationStartPattern.test(line)) {
        collectingExplanation = true;
        collectingAnswer = false;
        const explanationMatch = line.match(explanationPattern);
        if (explanationMatch && explanationMatch[1]) {
          currentQuestion.explanation = explanationMatch[1].trim();
        }
        continue;
      }
      
      if (collectingAnswer && line) {
        currentQuestion.answer += (currentQuestion.answer ? '\n' : '') + line;
        continue;
      }
      
      if (collectingExplanation && line) {
        currentQuestion.explanation += (currentQuestion.explanation ? '\n' : '') + line;
        continue;
      }
      
      if (!collectingAnswer && !collectingExplanation) {
        currentQuestion.text += (currentQuestion.text ? '\n' : '') + rawLine;
      }
    }
  }
  
  if (currentQuestion) {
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
          answer: '参考答案：请根据PDF内容自行作答',
          explanation: '这是从PDF提取的题目，请在下方输入框中作答，提交后可查看参考答案'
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
      <p class="question-text" style="white-space: pre-wrap;">${escapeHtml(q.text)}</p>
      <div class="answer-input-section">
        <label>请输入你的答案：</label>
        <textarea class="answer-textarea" name="answer-${q.id}" placeholder="在此输入你的答案..."></textarea>
      </div>
    </div>
  `).join('');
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
  
  const results = [];
  
  currentExamQuestions.forEach((q, index) => {
    const userAnswerTextarea = document.querySelector(`textarea[name="answer-${q.id}"]`);
    const userAnswer = userAnswerTextarea ? userAnswerTextarea.value.trim() : '';
    
    results.push({
      question: q,
      userAnswer: userAnswer,
      index: index + 1
    });
  });
  
  scoreElement.textContent = '自行批改';
  scoreElement.className = 'score';
  
  resultContainer.innerHTML = results.map(r => `
    <div class="result-card">
      <div class="question-header">
        <span class="question-number">${r.index}</span>
      </div>
      <p class="question-text" style="white-space: pre-wrap;">${escapeHtml(r.question.text)}</p>
      
      <div class="answer-section">
        <div class="answer-row" style="margin-bottom: 1rem;">
          <span class="answer-label">你的答案：</span>
        </div>
        <div class="user-answer-content" style="background: #fff5f5; padding: 1rem; border-radius: 8px; border-left: 3px solid #dc3545; white-space: pre-wrap; min-height: 60px;">
          ${r.userAnswer ? escapeHtml(r.userAnswer) : '<span style="color: #999;">未作答</span>'}
        </div>
      </div>
      
      <div class="reference-section">
        <div class="reference-label">参考答案</div>
        <div class="reference-content">
          ${r.question.answer ? escapeHtml(r.question.answer) : '<span style="color: #999;">暂无参考答案，请对照PDF自行批改</span>'}
        </div>
        ${r.question.explanation ? `
          <div style="margin-top: 1rem; padding-top: 1rem; border-top: 1px dashed #e0e0e0;">
            <p style="font-weight: bold; color: #666; margin-bottom: 0.5rem;">📝 解析/说明：</p>
            <p style="color: #555; white-space: pre-wrap;">${escapeHtml(r.question.explanation)}</p>
          </div>
        ` : ''}
      </div>
    </div>
  `).join('');
  
  examArea.classList.add('hidden');
  resultArea.classList.remove('hidden');
  
  resultContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
  
  let currentConsecutiveDays = 0;
  const checkDate = new Date(today);
  
  for (let i = 0; i < 100; i++) {
    const dateStr = formatDate(checkDate.getFullYear(), checkDate.getMonth(), checkDate.getDate());
    if (signinDates.has(dateStr)) {
      currentConsecutiveDays++;
    } else if (dateStr === todayStr) {
      continue;
    } else {
      break;
    }
    checkDate.setDate(checkDate.getDate() - 1);
  }
  
  const currentStreak = document.getElementById('current-streak');
  currentStreak.textContent = `${currentConsecutiveDays} 天`;
  
  const getRewardDates = () => {
    const rewardDates = new Set();
    const sortedSignins = Array.from(signinDates).sort();
    
    if (sortedSignins.length === 0) return rewardDates;
    
    let streak = 0;
    let prevDate = null;
    
    for (const dateStr of sortedSignins) {
      const currentDate = new Date(dateStr);
      
      if (prevDate === null) {
        streak = 1;
      } else {
        const dayDiff = (currentDate - prevDate) / (1000 * 60 * 60 * 24);
        if (dayDiff === 1) {
          streak++;
        } else {
          streak = 1;
        }
      }
      
      if (streak % 10 === 0 && streak > 0) {
        rewardDates.add(dateStr);
      }
      
      prevDate = currentDate;
    }
    
    return rewardDates;
  };
  
  const rewardDates = getRewardDates();
  
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = formatDate(currentYear, currentMonth, day);
    const isSigned = signinDates.has(dateStr);
    const isToday = dateStr === todayStr;
    const isRewardDay = rewardDates.has(dateStr);
    
    let classes = 'calendar-day';
    if (isToday) classes += ' today';
    if (isSigned) classes += ' signed';
    
    let rewardBadge = '';
    if (isRewardDay) {
      rewardBadge = '<span class="reward-badge">�</span>';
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
  
  const signinRecords = await getSigninRecords();
  const sortedSignins = signinRecords.map(r => r.date).sort();
  
  let currentConsecutiveDays = 0;
  const checkDate = new Date(today);
  
  for (let i = 0; i < 100; i++) {
    const dateStr = formatDate(checkDate.getFullYear(), checkDate.getMonth(), checkDate.getDate());
    if (sortedSignins.includes(dateStr)) {
      currentConsecutiveDays++;
    } else if (dateStr === todayStr) {
      currentConsecutiveDays++;
    } else {
      break;
    }
    checkDate.setDate(checkDate.getDate() - 1);
  }
  
  let streak = 0;
  let prevDate = null;
  let isNewReward = false;
  
  for (const dateStr of sortedSignins) {
    const currentDate = new Date(dateStr);
    
    if (prevDate === null) {
      streak = 1;
    } else {
      const dayDiff = (currentDate - prevDate) / (1000 * 60 * 60 * 24);
      if (dayDiff === 1) {
        streak++;
      } else {
        streak = 1;
      }
    }
    
    if (streak % 10 === 0 && dateStr === todayStr) {
      isNewReward = true;
    }
    
    prevDate = currentDate;
  }
  
  await renderCalendar();
  
  if (isNewReward) {
    alert('� 恭喜！你已经连续签到' + currentConsecutiveDays + '天了！获得鲜花奖励！日期表上已标记奖励图标！');
  } else {
    alert(`✅ 签到成功！已连续签到 ${currentConsecutiveDays} 天\n\n💡 提示：每连续签到10天，日期表上会显示🌸鲜花奖励图标！`);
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
