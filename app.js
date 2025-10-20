 // Friendly, defensive JS — wrapped in DOMContentLoaded
  document.addEventListener('DOMContentLoaded', () => {
    // helpers
    const $ = s => document.querySelector(s);
    const $$ = s => Array.from(document.querySelectorAll(s));

    // keys & state
    const STORAGE = 'nabung_pro_v1';
    const GOAL_KEY = 'nabung_pro_goal_v1';
    const NOTIF_KEY = 'nabung_pro_notif_v1';
    let transactions = [];
    let chart = null;

    function currency(n){ return 'Rp ' + (Number(n)||0).toLocaleString('id-ID'); }

    function load(){ try{ transactions = JSON.parse(localStorage.getItem(STORAGE)) || []; }catch(e){ transactions = []; } }
    function save(){ localStorage.setItem(STORAGE, JSON.stringify(transactions)); }

    function getGoal(){ try{ return JSON.parse(localStorage.getItem(GOAL_KEY)) || {name:'',amount:0}; }catch(e){ return {name:'',amount:0}; } }
    function setGoal(g){ localStorage.setItem(GOAL_KEY, JSON.stringify(g)); }

    function getNotif(){ try{ return JSON.parse(localStorage.getItem(NOTIF_KEY)) || {notified:false}; }catch(e){ return {notified:false}; } }
    function setNotif(n){ localStorage.setItem(NOTIF_KEY, JSON.stringify(n)); }

    // Chart setup
    const chartCanvas = $('#chart');
    function buildSeries(){
      const sorted = [...transactions].sort((a,b)=> new Date(a.date) - new Date(b.date));
      const labels = [];
      const data = [];
      let bal = 0;
      sorted.forEach(t=>{ bal += (t.type==='in'?1:-1)*Number(t.amount); labels.push(t.date); data.push(bal); });
      if(labels.length===0){ labels.push(new Date().toISOString().slice(0,10)); data.push(0); }
      return {labels,data};
    }

    function renderChart(){
      const s = buildSeries();
      const dark = document.body.dataset.theme === 'dark';
      const cfg = {
        type: 'line',
        data: { labels: s.labels, datasets: [{ label:'Saldo', data: s.data, fill: true, tension: 0.32, borderWidth: 2, pointRadius: 4, backgroundColor: dark ? 'rgba(6,182,212,0.12)' : 'rgba(14,165,164,0.12)', borderColor: dark ? 'rgba(6,182,212,0.95)' : 'rgba(6,182,212,0.95)' }] },
        options: { plugins:{legend:{display:false}}, responsive:true, maintainAspectRatio:false, scales:{ x:{ grid:{display:false}, ticks:{ color: dark ? '#cbd5e1' : '#475569' } }, y:{ ticks:{ color: dark ? '#cbd5e1' : '#475569', callback: v => new Intl.NumberFormat('id-ID').format(v) }, grid:{ color: dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)' } } } }
      };
      try{ if(chart) chart.destroy(); chart = new Chart(chartCanvas.getContext('2d'), cfg); }catch(err){ console.error('Chart error', err); }
    }

    // UI renderers
    function renderMetrics(){
      const totalIn = transactions.filter(t=>t.type==='in').reduce((s,t)=>s+Number(t.amount),0);
      const totalOut = transactions.filter(t=>t.type==='out').reduce((s,t)=>s+Number(t.amount),0);
      const bal = totalIn - totalOut;
      $('#balance').textContent = currency(bal);
      $('#totalIn').textContent = currency(totalIn);
      $('#totalOut').textContent = currency(totalOut);
      renderGoal(bal);
    }

    function renderTxTable(){
      const tbody = $('#txTable tbody'); if(!tbody) return;
      tbody.innerHTML = '';
      const sorted = [...transactions].sort((a,b)=> new Date(b.date) - new Date(a.date));
      sorted.forEach((t, idx)=>{
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${t.date}</td><td class="note">${t.note||'-'}</td><td>${t.type==='in'?'Setor':'Tarik'}</td><td>${currency(t.amount)}</td><td><button data-idx="${idx}" class="btn secondary del">Hapus</button></td>`;
        tbody.appendChild(tr);
      });
      $$('.del').forEach(btn=>btn.addEventListener('click', e=>{
        const idx = Number(e.currentTarget.dataset.idx);
        const sortedDesc = [...transactions].sort((a,b)=> new Date(b.date) - new Date(a.date));
        const toRemove = sortedDesc[idx];
        const orig = transactions.findIndex(x=>x === toRemove);
        if(orig>-1){ transactions.splice(orig,1); save(); refreshAll(); showToast('Transaksi dihapus.', 'info'); }
      }));
    }

    function renderGoal(balance){
      const goal = getGoal();
      const fill = $('#progressFill');
      const text = $('#goalText');
      if(!fill || !text) return;
      if(!goal || !goal.amount || goal.amount<=0){ fill.style.width='0%'; text.textContent='Belum ada target.'; return; }
      const pct = Math.min((balance/goal.amount)*100,100);
      fill.style.width = pct + '%';
      const name = goal.name ? `${goal.name} — ` : '';
      text.textContent = `🎯 ${name}${currency(Math.max(balance,0))} dari ${currency(goal.amount)} (${pct.toFixed(1)}%)`;
      const notif = getNotif();
      if(balance >= goal.amount && !notif.notified){ showToast(`Selamat! Target '${goal.name || 'Tabungan'}' tercapai 🎉`, 'success'); setNotif({notified:true}); }
    }

    // toasts
    function showToast(message, type='info', ttl=4200){
      const wrap = $('#toasts'); if(!wrap) return;
      const t = document.createElement('div'); t.className = 'toast ' + type;
      const ico = document.createElement('div'); ico.className='ico'; ico.textContent = type==='success' ? '🎉' : (type==='danger' ? '💸' : 'ℹ️');
      const content = document.createElement('div'); content.innerHTML = `<div style="font-weight:700">${type==='success'?'Sukses':(type==='danger'?'Perhatian':'Info')}</div><div class="small" style="margin-top:6px">${message}</div>`;
      t.appendChild(ico); t.appendChild(content); wrap.appendChild(t);
      requestAnimationFrame(()=> t.classList.add('show'));
      const tm = setTimeout(()=>{ t.classList.remove('show'); t.classList.add('hide'); setTimeout(()=> t.remove(),300); }, ttl);
      t.addEventListener('click', ()=>{ clearTimeout(tm); t.classList.remove('show'); t.classList.add('hide'); setTimeout(()=> t.remove(),300); });
    }

    // actions
    $('#txForm').addEventListener('submit', e=>{
      e.preventDefault();
      const date = $('#txDate').value || new Date().toISOString().slice(0,10);
      const amount = Math.abs(Number($('#txAmount').value || 0));
      const type = $('#txType').value;
      const note = $('#txNote').value.trim();
      if(!amount || amount<=0){ alert('Masukkan nominal yang valid'); return; }
      transactions.push({date,amount,type,note}); save(); refreshAll();
      showToast(type==='in' ? `${currency(amount)} berhasil ditambahkan.` : `${currency(amount)} berhasil ditarik.`, type==='in' ? 'success' : 'danger');
      $('#txForm').reset();
    });

    $('#showTxList').addEventListener('click', ()=>{ const sec = $('#txSection'); if(!sec) return; sec.style.display = sec.style.display === 'none' ? 'block' : 'none'; if(sec.style.display==='block') renderTxTable(); });

    $('#saveGoal').addEventListener('click', ()=>{
      const name = $('#goalName').value.trim();
      const amount = Math.abs(Number($('#goalAmount').value || 0));
      if(!amount || amount<=0){ alert('Masukkan nominal target yang valid'); return; }
      setGoal({name,amount}); setNotif({notified:false}); refreshAll(); showToast('Target tersimpan.', 'info');
    });

    $('#clearGoal').addEventListener('click', ()=>{ setGoal({name:'',amount:0}); setNotif({notified:false}); refreshAll(); showToast('Target dihapus.', 'info'); });

    $('#exportBtn').addEventListener('click', ()=>{
      if(transactions.length===0){ alert('Tidak ada data untuk diekspor'); return; }
      const rows = [['date','type','amount','note'], ...transactions.map(t=>[t.date,t.type,t.amount,`"${(t.note||'').replace(/"/g,'""')}"`])];
      const csv = rows.map(r=>r.join(',')).join('\n');
      const blob = new Blob([csv], {type:'text/csv'}); const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'nabung_export.csv'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      showToast('CSV berhasil dibuat.', 'info');
    });

    $('#resetBtn').addEventListener('click', ()=>{
      if(!confirm('Reset semua data?')) return; transactions = []; save(); setGoal({name:'',amount:0}); setNotif({notified:false}); localStorage.removeItem(GOAL_KEY); localStorage.removeItem(NOTIF_KEY); refreshAll(); showToast('Semua data telah direset.', 'info');
    });

    // theme
    function setTheme(t){ document.body.dataset.theme = t; $('#themeToggle').textContent = t==='dark' ? '🌙' : '🌞'; localStorage.setItem('nabung_theme', t); renderChart(); }
    $('#themeToggle').addEventListener('click', ()=> setTheme(document.body.dataset.theme==='dark' ? 'light' : 'dark'));
    (function(){ const st = localStorage.getItem('nabung_theme') || 'light'; setTheme(st); })();

    // init
    function refreshAll(){ renderMetrics(); renderChart(); renderTxTable(); }
    function init(){ load(); const goal = getGoal(); if(goal && goal.amount>0){ $('#goalName').value = goal.name || ''; $('#goalAmount').value = goal.amount; } renderChart(); renderMetrics(); }
    init();
  });