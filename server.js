const http = require("http");
const url = require("url");

const PORT = process.env.PORT || 3000;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "";
const APP_SECRET = process.env.APP_SECRET || "";

let messages = [];

const server = http.createServer(async (req, res) => {

    res.setHeader("Content-Type", "application/json; charset=utf-8");

    const parsed = url.parse(req.url, true);
    const path = parsed.pathname;

    // الصفحة الرئيسية
    if (req.method === "GET" && path === "/") {
        return res.end(JSON.stringify({
            status: "online",
            service: "World Numbers Server"
        }));
    }

    // فحص حالة الخادم
    if (req.method === "GET" && path === "/health") {
        return res.end(JSON.stringify({
            ok: true,
            service: "World Numbers API"
        }));
    }

    // عرض الأرقام والأسعار من OnlineSim
    if (req.method === "GET" && path === "/api/numbers/stats") {

        const country = String(parsed.query.country || "all");

        if (!/^(all|0|[0-9]{1,4})$/.test(country)) {
            res.statusCode = 400;
            return res.end(JSON.stringify({
                error: "INVALID_COUNTRY"
            }));
        }

        try {
            const apiUrl =
                "https://onlinesim.io/api/getNumbersStats.php" +
                "?country=" + encodeURIComponent(country) +
                "&lang=en";

            const response = await fetch(apiUrl);

            const data = await response.json();

            res.statusCode = response.status;

            return res.end(JSON.stringify(data));

        } catch (error) {

            res.statusCode = 502;

            return res.end(JSON.stringify({
                error: "UPSTREAM_UNAVAILABLE"
            }));
        }
    }

    // استقبال رسائل SMS
    if (req.method === "POST" &&
        path === "/receive/" + WEBHOOK_SECRET) {

        let body = "";

        req.on("data", chunk => {
            body += chunk;

            if (body.length > 65536) {
                req.destroy();
            }
        });

        req.on("end", () => {

            try {
                const data = JSON.parse(body);

                messages.unshift({
                    data: data,
                    receivedAt: new Date().toISOString()
                });

                messages = messages.slice(0, 50);

                res.end(JSON.stringify({
                    success: true,
                    message: "SMS received"
                }));

            } catch {

                res.statusCode = 400;

                res.end(JSON.stringify({
                    error: "Invalid JSON"
                }));
            }
        });

        return;
    }

    // عرض الرسائل
    if (req.method === "GET" && path === "/messages") {

        if (!APP_SECRET ||
            req.headers.authorization !== "Bearer " + APP_SECRET) {

            res.statusCode = 401;

            return res.end(JSON.stringify({
                error: "Unauthorized"
            }));
        }

        return res.end(JSON.stringify(messages));
    }

    // صفحة غير موجودة
    res.statusCode = 404;

    res.end(JSON.stringify({
        error: "Not found"
    }));

});

server.listen(PORT, "0.0.0.0", () => {
    console.log("World Numbers Server is running");
});
