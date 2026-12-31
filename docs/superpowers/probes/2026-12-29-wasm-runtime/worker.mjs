// No native handles leave this worker.
self.onmessage = async ({ data: { lang, input } }) => {
  try {
    if (!/^[a-z]+$/.test(lang)) throw Error('Invalid grammar');
    const response = await fetch('./' + lang + '.wasm');
    if (!response.ok) throw Error(lang + ' Wasm download failed: ' + response.status);
    const { execute } = await import('./' + lang + '.mjs');
    self.postMessage(await execute(await response.arrayBuffer(), input));
  } catch (error) {
    self.postMessage({ error: error.message, trace: error.stack });
  }
};
