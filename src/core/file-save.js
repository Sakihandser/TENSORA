// Open the picker during the click gesture, before generating or fetching data.
async function chooseExportFile(name, mime, extension) {
  if (typeof window.showSaveFilePicker !== 'function') return downloadHandle(name, mime);
  try {
    return await window.showSaveFilePicker({
      id: 'fem-exports',
      suggestedName: name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_'),
      types: [{description: extension.slice(1).toUpperCase(), accept: {[mime]: [extension]}}],
    });
  } catch (error) {
    if (error.name === 'AbortError') return null;
    throw error;
  }
}

// Browsers without a save dialog (Firefox, for example) store the file in their download folder.
function downloadHandle(name, mime) {
  return {async createWritable() {
    const parts = [];
    return {
      async write(chunk) { parts.push(chunk); },
      async close() {
        const url = URL.createObjectURL(new Blob(parts, {type: mime}));
        const link = document.createElement('a');
        link.href = url;
        link.download = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      },
      async abort() { parts.length = 0; },
    };
  }};
}

// close() commits the file; abort() preserves an existing file on failure.
async function writeExportFile(handle, produce) {
  const writable = await handle.createWritable();
  try {
    await produce(writable);
    await writable.close();
  } catch (error) {
    try { await writable.abort(); } catch { /* Preserve the original error. */ }
    throw error;
  }
}

async function writeExportChunks(handle, chunks) {
  await writeExportFile(handle, async writable => {
    for await (const chunk of chunks) await writable.write(chunk);
  });
}
