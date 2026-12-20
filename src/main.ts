import './style.css';
import { ctx, save } from './ui/ctx';
import { initCourses, renderCourses, renderList, renderProg, renderSum } from './ui/courses';
import { initFile } from './ui/file';
import { initGrid, renderGrid, renderWeeks } from './ui/grid';
import { initOcr } from './ui/ocr';
import { initTheme } from './ui/theme';
import { initTools, renderOff, renderPicked } from './ui/tools';

ctx.renderGrid = renderGrid;
ctx.renderAll = () => {
  renderSum();
  renderCourses();
  renderGrid();
  renderPicked();
  renderOff();
  save();
};

initTheme();
initCourses();
initOcr();
initGrid();
initTools();
initFile(() => {
  renderProg();
  renderList();
  renderWeeks();
  ctx.renderAll();
});

renderOff();
renderSum();
renderGrid();

