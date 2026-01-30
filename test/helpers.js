const cmd = process.argv[2];
if (cmd === 'uuid') {
  console.log(require('crypto').randomUUID());
  process.exit(0);
}
if (cmd === 'json') {
  const keys = process.argv.slice(3);
  let data = '';
  process.stdin.on('data', (c) => (data += c));
  process.stdin.on('end', () => {
    try {
      const j = JSON.parse(data);
      for (const k of keys) {
        const v = j[k];
        if (v != null && v !== '') {
          console.log(String(v));
          process.exit(0);
        }
      }
    } catch (_e) {}
    process.exit(0);
  });
}
