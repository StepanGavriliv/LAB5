// Додано обробку параметрів -H, -p, -c, -s
const { Command } = require('commander'); // бібліотека для параметрів командного рядка
const http = require('http');             // модуль для створення HTTP-сервера
const fs = require('fs').promises;        // модуль для роботи з файлами 
const path = require('path');             // модуль для роботи з шляхами
const superagent = require('superagent'); // бібліотека для HTTP-запитів (http.cat)

const program = new Command();            // створюємо об’єкт команд

program
  .requiredOption('-H, --host <host>', 'Host address')       // параметр: хост
  .requiredOption('-p, --port <port>', 'Port number')        // параметр: порт
  .requiredOption('-c, --cache <path>', 'Cache directory')   // параметр: директорія кешу
  .requiredOption('-s, --static <path>', 'Static files directory'); // параметр: директорія статичних файлів

program.parse(process.argv);              // парсимо аргументи
const options = program.opts();           // отримує об’єкт параметрів

const cacheDir = path.resolve(options.cache);   // абсолютний шлях до кешу
const staticDir = path.resolve(options.static); // абсолютний шлях до статичних файлів

// Створення кешу, якщо не існує
async function ensureCacheDir() {
  try {
    await fs.mkdir(cacheDir, { recursive: true }); // створює папку кешу
  } catch (err) {
    console.error("❌ Помилка створення кешу:", err);
  }
}
ensureCacheDir();

const server = http.createServer(async (req, res) => {
  const code = req.url.slice(1); // /404 → "404"
  const filePath = path.join(cacheDir, `${code}.jpg`); // шлях до файлу в кеші

  if (!code) {
    res.writeHead(400);
    return res.end("Bad Request");
  }

  if (req.method === 'GET') {
    try {
      const data = await fs.readFile(filePath); // читає з кешу
      res.writeHead(200, { 'Content-Type': 'image/jpeg' });
      return res.end(data);
    } catch {
      try {
        const response = await superagent.get(`https://http.cat/${code}`).buffer(true); // качає з http.cat
        const data = response.body;
        await fs.writeFile(filePath, data); // зберігає у кеш
        res.writeHead(200, { 'Content-Type': 'image/jpeg' });
        return res.end(data);
      } catch {
        const fallbackPath = path.join(staticDir, `${code}.jpg`); // пробує зі static
        try {
          const fallback = await fs.readFile(fallbackPath);
          res.writeHead(200, { 'Content-Type': 'image/jpeg' });
          return res.end(fallback);
        } catch {
          res.writeHead(404);
          return res.end("Not Found");
        }
      }
    }
  }

  else if (req.method === 'PUT') {
    let body = [];
    req.on('data', chunk => body.push(chunk)); // збирає дані
    req.on('end', async () => {
      const data = Buffer.concat(body);
      await fs.writeFile(filePath, data); // записує у кеш
      res.writeHead(201);
      res.end("Created");
    });
  }

  else if (req.method === 'DELETE') {
    try {
      await fs.unlink(filePath); // видаляє файл з кешу
      res.writeHead(200);
      res.end("Deleted");
    } catch {
      res.writeHead(404);
      res.end("Not Found");
    }
  }

  else {
    res.writeHead(405);
    res.end("Method Not Allowed");
  }
});

server.listen(options.port, options.host, () => {
  console.log(`✅ Server running at http://${options.host}:${options.port}/`);
});