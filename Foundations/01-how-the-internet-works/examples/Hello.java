import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;

void main() throws Exception {
    var server = HttpServer.create(new InetSocketAddress(8080), 0);
    server.createContext("/", exchange -> {
        var body = ("Hello from Java! You asked for " + exchange.getRequestURI() + "\n").getBytes();
        exchange.sendResponseHeaders(200, body.length);
        exchange.getResponseBody().write(body);
        exchange.close();
    });
    server.start();
}
