import { buildExport, download, planExport, type ExportFormat, type ExportPlan } from '../export';
import type { App } from './app';
import { $, toast } from './dom';

/** The Export dialog: format, scale, the size it will make, and the download. */
export function initExportDialog(app: App): void {
  const dialog = $<HTMLDialogElement>('export-dialog');
  const sizeLine = $('export-size');
  const scaleSelect = $<HTMLSelectElement>('export-scale');
  const go = $<HTMLButtonElement>('export-go');

  const currentPlan = (): { plan: ExportPlan; scale: number } => {
    const checked = dialog.querySelector<HTMLInputElement>('input[name="format"]:checked');
    const format = (checked?.value ?? 'png') as ExportFormat;
    const scale = Number(scaleSelect.value);
    const { editor, settings } = app;
    return { plan: planExport(format, editor.sprite, scale, settings.fps, editor.frame), scale };
  };

  function update(): void {
    const { plan } = currentPlan();
    let text = plan.summary;
    if (plan.problem) text += `. ${plan.problem}`;
    else if (plan.slow) text += '. Large file: the page may pause for a few seconds.';
    sizeLine.textContent = text;
    sizeLine.classList.toggle('is-warning', plan.problem !== null || plan.slow);
    go.disabled = plan.problem !== null;
  }

  dialog.addEventListener('change', update);

  $('export-btn').addEventListener('click', () => {
    update();
    dialog.showModal();
  });

  go.addEventListener('click', () => {
    const { plan, scale } = currentPlan();
    const { editor, settings } = app;
    go.disabled = true;
    go.setAttribute('aria-busy', 'true');
    // Let the button show its busy state before a large GIF blocks the page.
    window.setTimeout(() => {
      buildExport(plan, editor.sprite, scale, settings.fps, editor.frame)
        .then((blob) => {
          download(blob, plan.fileName);
          dialog.close('done');
          toast('Download started');
        })
        .catch(() => toast('Export failed in this browser'))
        .finally(() => {
          go.removeAttribute('aria-busy');
          update();
        });
    }, 30);
  });
}
