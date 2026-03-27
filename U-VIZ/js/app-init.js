// ══ INIT ══
if(_dremioSession){
  var _badge=document.getElementById('dsBadge');
  if(_badge) _badge.textContent=_dremioSession.label;
}
initFilterBar();
renderExplore();
initPlaceDcOptions();
initPageBL();
initDremio();

// ── Bouton Replier : panneau liste baies (Explorer) ──
(function(){
  var btn = document.getElementById('explCollapseBtn');
  var panel = document.getElementById('explRackListPanel');
  if(!btn || !panel) return;
  btn.addEventListener('click', function(){
    var collapsed = panel.classList.toggle('collapsed');
    btn.textContent = collapsed ? '▼ Déplier' : '▲ Replier';
    // Quand déplié : max-height plus grande pour voir plus de baies
    if(!collapsed) panel.style.maxHeight = '';
  });
})();

// ── Bouton Replier : chassis dans Localiser ──
(function(){
  var btn = document.getElementById('lrwCollapseBtn');
  var wrap = document.getElementById('lrwChassisWrap');
  if(!btn || !wrap) return;
  btn.addEventListener('click', function(){
    var collapsed = wrap.classList.toggle('collapsed');
    btn.textContent = collapsed ? '▼ Déplier' : '▲ Replier';
  });
})();
