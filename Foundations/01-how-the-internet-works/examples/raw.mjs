import net from 'node:net';
net.createServer((socket) => {
  socket.once('data', (bytes) => {
    console.log(bytes.toString().replaceAll('\r\n', '\\r\\n\n'));
    socket.end('HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: 3\r\n\r\nHi!');
  });
}).listen(8099, '127.0.0.1');
