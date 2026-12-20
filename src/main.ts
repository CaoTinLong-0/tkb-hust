// font Archivo tự host (gói @fontsource-variable, có trục độ dày + độ rộng, bộ chữ tiếng Việt): không gọi Google Fonts
import '@fontsource-variable/archivo/wdth.css';
import './style.css';
import { ctx, fixAllSelections, save } from './ui/ctx';
import { collapseAll, initCourses, renderCohorts, renderCourses, renderProg, renderRecent, renderSum } from './ui/courses';
import { closeSuggest, initSuggest } from './ui/suggest';
import { initAuto } from './ui/auto';
import { initDrawer, renderDrawer, setDrawer } from './ui/drawer';
import { initPlans, renderPlans } from './ui/plans';
import { applyShare, initShare } from './ui/share';
import { initFile } from './ui/file';
import { initGrid, renderGrid, renderWeeks } from './ui/grid';
import { initOcr } from './ui/ocr';
import { initTheme } from './ui/theme';
import { initTools, renderOpts, renderPicked } from './ui/tools';

ctx.renderGrid = renderGrid;
ctx.renderAll = () => {
  renderPlans();
  renderSum();
  renderDrawer();
  renderRecent();
  renderCourses();
  renderGrid();
  renderPicked();
  renderOpts();
  save();
};

initTheme();
initDrawer();
initCourses();
initSuggest();
initOcr();
initGrid();
initTools();
initAuto();
initPlans();
initShare();
initFile(() => {
  renderProg();
  renderCohorts();
  renderWeeks();
  fixAllSelections();
  ctx.renderAll();
  applyShare();
});

renderPlans();
renderOpts();
renderCohorts();
applyShare();
renderSum();
renderGrid();


// phím tắt: "/" vào ô thêm môn, Esc thu gọn mọi môn
document.addEventListener('keydown', e => {
  const t = e.target as HTMLElement;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable;
  if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    setDrawer(true);
    document.getElementById('codeInput')?.focus();
  } else if (e.key === 'Escape') {
    closeSuggest();
    setDrawer(false);
    if (typing) (t as HTMLInputElement).blur();
    collapseAll();
  }
});
