(() => {
  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = "wordflow-progress-v1";
  const ALL_WORDS = [...window.WORDS, ...(window.CET_WORDS || [])];
  let WORDS = ALL_WORDS;
  let selectedBank = "all";
  const today = () => new Date().toLocaleDateString("en-CA");
  const freshState = () => ({ learned:{}, review:[], mastered:[], daily:{}, streak:0, lastDay:"", quiz:{correct:0,total:0} });
  let state;
  try { state = {...freshState(), ...JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}")}; }
  catch { state = freshState(); }
  let index = 0, reviewIndex = 0, quizQuestions = [], quizIndex = 0, quizCorrect = 0, quizLocked = false;

  function save(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); updateStats(); }
  function setWordBank(bank){
    selectedBank=bank;
    WORDS=bank==="all"?ALL_WORDS:ALL_WORDS.filter(w=>w.category===bank);
    index=0;reviewIndex=0;
    $("word-bank").value=bank;
    $("word-bank").disabled=false;
    renderLearn();
    if($("view-review").classList.contains("active"))renderReview();
    if($("view-quiz").classList.contains("active"))$("quiz-panel").innerHTML='<div class="quiz-start"><div class="quiz-icon">✍️</div><h2>准备好开始测试了吗？</h2><p>题目来自当前选择的词库。</p><button class="button button-primary" id="start-quiz">开始测试</button></div>';
    const startButton=$("start-quiz");
    if(startButton)startButton.onclick=startQuiz;
  }
  function dayRecord(){ const d=today(); state.daily[d] ||= {learned:0}; return state.daily[d]; }
  function markStudied(word){
    if(!state.learned[word.id]) { state.learned[word.id]=true; dayRecord().learned++; }
    if(state.lastDay!==today()){
      const yesterday=new Date(Date.now()-86400000).toLocaleDateString("en-CA");
      state.streak = state.lastDay===yesterday ? (state.streak||0)+1 : 1;
      state.lastDay=today();
    }
  }
  function updateStats(){
    const due=state.review.length, mastered=state.mastered.length, learned=Object.keys(state.learned).length;
    $("today-learned").textContent=dayRecord().learned||0;
    $("mastered-count").textContent=mastered;
    $("due-count").textContent=due;
    $("review-count").textContent=due;
    $("streak").textContent=state.streak||0;
    $("stat-total").textContent=learned;
    $("stat-mastered").textContent=mastered;
    $("stat-accuracy").textContent=state.quiz.total?Math.round(state.quiz.correct/state.quiz.total*100)+"%":"—";
    $("progress-text").textContent=Math.min(dayRecord().learned||0,10)+" / 10";
    $("daily-progress").style.width=Math.min((dayRecord().learned||0)*10,100)+"%";
    $("date-chip").textContent=new Date().toLocaleDateString("zh-CN",{month:"long",day:"numeric",weekday:"long"});
    $("today-label").textContent=new Date().toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"}).toUpperCase();
  }
  function showWord(word, target){
    target.innerHTML = `<div class="word-card-top"><span class="tag">${word.category}</span><span class="word-index">${word.word}</span></div>
      <div class="word-main"><div><h2>${word.word}</h2><p class="phonetic">${word.phonetic}</p></div><button class="sound-button" data-speak="${word.word}" aria-label="播放发音">🔊</button></div>
      <div class="word-meaning">${word.meaning}</div><div class="word-example"><span>例句 EXAMPLE</span><p>${word.example}</p><small>${word.translation}</small></div>`;
  }
  function renderLearn(){
    const word=WORDS[index%WORDS.length];
    $("word-category").textContent=word.category;$("word-index").textContent=String(index+1).padStart(2,"0")+" / "+WORDS.length;
    $("word-text").textContent=word.word;$("word-phonetic").textContent=word.phonetic;$("word-meaning").textContent=word.meaning;
    $("word-example").textContent=word.example;$("word-translation").textContent=word.translation;
  }
  function speak(word){
    if(!("speechSynthesis" in window)){alert("当前浏览器暂不支持语音朗读。");return;}
    speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(word);utterance.lang="en-US";utterance.rate=.88;speechSynthesis.speak(utterance);
  }
  function study(known){
    const word=WORDS[index%WORDS.length];markStudied(word);
    state.review=state.review.filter(id=>id!==word.id);
    state.mastered=state.mastered.filter(id=>id!==word.id);
    if(known) state.mastered.push(word.id); else state.review.push(word.id);
    save();index=(index+1)%WORDS.length;renderLearn();
  }
  function renderReview(){
    const list=state.review.map(id=>WORDS.find(w=>w.id===id)).filter(Boolean);
    $("review-summary").textContent=`共有 ${list.length} 个需要加强记忆的单词。`;
    $("review-card").classList.toggle("hidden",!list.length);$("review-empty").classList.toggle("hidden",!!list.length);
    if(!list.length)return;
    reviewIndex=Math.min(reviewIndex,list.length-1);
    const word=list[reviewIndex];showWord(word,$("review-card"));
    $("review-card").insertAdjacentHTML("beforeend",`<div class="word-actions"><button class="button button-light" id="review-again">还不熟悉</button><button class="button button-primary" id="review-known">已经记住 ✓</button></div><div class="card-footer"><button class="text-button" id="review-prev">← 上一个</button><span>${reviewIndex+1} / ${list.length}</span><button class="text-button" id="review-next">下一个 →</button></div>`);
    $("review-again").onclick=()=>{reviewIndex=(reviewIndex+1)%list.length;renderReview();};
    $("review-known").onclick=()=>{const id=word.id;state.review=state.review.filter(x=>x!==id);if(!state.mastered.includes(id))state.mastered.push(id);save();renderReview();};
    $("review-prev").onclick=()=>{reviewIndex=(reviewIndex-1+list.length)%list.length;renderReview();};
    $("review-next").onclick=()=>{reviewIndex=(reviewIndex+1)%list.length;renderReview();};
  }
  function startQuiz(){
    if(WORDS.length<4){$("quiz-panel").innerHTML="<p>当前词库单词不足，无法生成测试。</p>";return;}
    quizQuestions=[...WORDS].sort(()=>Math.random()-.5).slice(0,10);quizIndex=0;quizCorrect=0;quizLocked=false;renderQuestion();
  }
  function renderQuestion(){
    const panel=$("quiz-panel");
    if(quizIndex>=quizQuestions.length){
      state.quiz.correct+=quizCorrect;state.quiz.total+=quizQuestions.length;save();
      const pct=Math.round(quizCorrect/quizQuestions.length*100);
      panel.innerHTML=`<div class="quiz-result"><div class="quiz-icon">🏆</div><p class="eyebrow">TEST COMPLETED</p><h2>本轮测试完成！</h2><strong>${pct}%</strong><p>答对 ${quizCorrect} 题，共 ${quizQuestions.length} 题。</p><button class="button button-primary" id="restart-quiz">再测一次</button></div>`;
      $("restart-quiz").onclick=startQuiz;return;
    }
    quizLocked=false;const word=quizQuestions[quizIndex];
    const options=[word,...WORDS.filter(w=>w.id!==word.id).sort(()=>Math.random()-.5).slice(0,3)].sort(()=>Math.random()-.5);
    panel.innerHTML=`<div class="quiz-meta"><span>每日测试</span><span>${quizIndex+1} / ${quizQuestions.length}</span></div><div class="progress-track" style="width:100%;margin-top:12px"><i style="width:${quizIndex/quizQuestions.length*100}%"></i></div><div class="quiz-question">${word.word}</div><div class="quiz-phonetic">${word.phonetic}</div><div class="quiz-options">${options.map((o,i)=>`<button class="quiz-option" data-answer="${o.id}">${["A","B","C","D"][i]}.　${o.meaning}</button>`).join("")}</div><p id="quiz-feedback" class="quiz-phonetic" style="margin-top:18px"></p>`;
    panel.querySelectorAll("[data-answer]").forEach(btn=>btn.onclick=()=>answerQuiz(Number(btn.dataset.answer),word.id,btn));
  }
  function answerQuiz(answer,correct,button){
    if(quizLocked)return;quizLocked=true;
    const right=answer===correct;if(right)quizCorrect++;
    button.classList.add(right?"correct":"wrong");
    const feedback=$("quiz-feedback");feedback.textContent=right?"回答正确！":"正确答案："+WORDS.find(w=>w.id===correct).meaning;
    if(!right){const correctBtn=$("quiz-panel").querySelector('[data-answer="'+correct+'"]');if(correctBtn)correctBtn.classList.add("correct");}
    const next=document.createElement("button");next.className="button button-primary";next.textContent=quizIndex===quizQuestions.length-1?"查看结果":"下一题";next.style.display="block";next.style.margin="12px auto 0";next.onclick=()=>{quizIndex++;renderQuestion();};$("quiz-panel").appendChild(next);
  }
  function renderStats(){
    const learned=Object.keys(state.learned).length,mastered=state.mastered.length,review=state.review.length;
    $("progress-overview").innerHTML=`<div class="overview-row"><strong>词库总量</strong><span>${WORDS.length} 个</span></div><div class="overview-row"><strong>已经学习</strong><span>${learned} 个</span></div><div class="overview-row"><strong>已经掌握</strong><span>${mastered} 个</span></div><div class="overview-row"><strong>待复习</strong><span>${review} 个</span></div><div class="overview-row"><strong>连续学习</strong><span>${state.streak||0} 天</span></div><div class="overview-row"><strong>累计测试</strong><span>${state.quiz.total} 题</span></div>`;
  }
  function navigate(view){
    document.querySelectorAll(".view").forEach(el=>el.classList.toggle("active",el.id==="view-"+view));
    document.querySelectorAll(".nav-item").forEach(el=>el.classList.toggle("active",el.dataset.view===view));
    const titles={learn:"单词学习",review:"错词复习",quiz:"每日测试",stats:"学习统计"};$("page-title").textContent=titles[view]||"单词学习";
    if(view==="learn")renderLearn();if(view==="review")renderReview();if(view==="stats")renderStats();
  }
  document.querySelectorAll(".nav-item").forEach(btn=>btn.addEventListener("click",()=>navigate(btn.dataset.view)));
  document.querySelectorAll("[data-go]").forEach(btn=>btn.addEventListener("click",()=>navigate(btn.dataset.go)));
  $("known-button").onclick=()=>study(true);$("unknown-button").onclick=()=>study(false);
  $("next-button").onclick=()=>{index=(index+1)%WORDS.length;renderLearn();};
  $("prev-button").onclick=()=>{index=(index-1+WORDS.length)%WORDS.length;renderLearn();};
  $("speak-button").onclick=()=>speak(WORDS[index%WORDS.length].word);
  $("start-quiz").onclick=startQuiz;
  $("word-bank").addEventListener("change",e=>setWordBank(e.target.value));
  $("theme-toggle").onclick=()=>{document.body.classList.toggle("dark");localStorage.setItem("wordflow-dark",document.body.classList.contains("dark")?"1":"0");};
  if(localStorage.getItem("wordflow-dark")==="1")document.body.classList.add("dark");
  document.addEventListener("click",e=>{const btn=e.target.closest("[data-speak]");if(btn)speak(btn.dataset.speak);});
  document.addEventListener("keydown",e=>{if(e.target.matches("input,textarea"))return;if(e.key==="ArrowRight"&&$("view-learn").classList.contains("active")){$("next-button").click();}if(e.key==="ArrowLeft"&&$("view-learn").classList.contains("active")){$("prev-button").click();}});
  updateStats();renderLearn();
  setWordBank("all");
})();