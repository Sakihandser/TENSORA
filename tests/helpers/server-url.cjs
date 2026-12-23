'use strict';
// The server announces its OS-assigned port once the listener is ready.
module.exports = function serverUrl(server) {
  return new Promise((resolve,reject) => {
    let output = '';
    const timer = setTimeout(() => reject(Error('Server did not start: '+output)), 30000);
    server.once('error', error => { clearTimeout(timer); reject(error); });
    server.once('exit', code => { clearTimeout(timer); reject(Error('Server exited '+code+': '+output)); });
    server.stderr.on('data', chunk => { output += chunk; });
    server.stdout.on('data', chunk => {
      output += chunk;
      const match = output.match(/http:\/\/127\.0\.0\.1:\d+\//);
      if (match) { clearTimeout(timer); resolve(match[0]); }
    });
  });
};
