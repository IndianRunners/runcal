// Share the picture or video where the phone can, otherwise save it.
export const shareCard = (blob, name, text) => shareFile(new File([blob], `${name}.${blob.type.split('/')[1] || 'png'}`, { type: blob.type }), text);
export async function shareFile(file, text) {
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return 'shared'; }
  } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return 'saved';
}
