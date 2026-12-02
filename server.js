const http = require("http");
const https = require("https");
const url = require("url");

const PORT = process.env.PORT || 3000;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "";
const APP_SECRET = process.env.APP_SECRET || "";

let messages = [];

function sendJSON(res, status, data) {
    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*"
    });
    res.end(JSON.stringify(data));
}

// الاتصال بمزود OnlineSim
function getOnlineSimStats(country) {
    return new Promise((resolve, reject) => {
        const apiUrl =
            "https://onlinesim.io/api/getNumbersStats.php?country=" +
            encodeURIComponent(country) + "&lang=en";

        https.get(apiUrl, response => {
            let body = "";

            response.on("data", chunk => {
                body += chunk;
            });

            response.on("end", () => {
                try {
                    resolve({
                        status: response.statusCode,
                        data: JSON.parse(body)
                    });
                } catch (error) {
                    reject(error);
                }
            });
        }).on("error", reject);
    });
}

const server = http.createServer(async (req, res) => {
    const parsed = url.parse(req.url, true);
    const path = parsed.pathname;

    // الصفحة الرئيسية
    if (req.method === "GET" && path === "/") {
        return sendJSON(res, 200, {
            status: "online",
            service: "World Numbers Server"
        });
    }

    // فحص حالة الخادم
    if (req.method === "GET" && path === "/health") {
        return sendJSON(res, 200, {
            ok: true,
            service: "World Numbers API"
        });
    }

    // عرض إحصاءات الأرقام والأسعار
    if (req.method === "GET" &&
        path === "/api/numbers/stats") {

        const country = String(parsed.query.country || "all");

        if (!/^(all|0|[0-9]{1,4})$/.test(country)) {
            return sendJSON(res, 400, {
                error: "INVALID_COUNTRY"
            });
        }

        try {
            const result = await getOnlineSimStats(country);

            if (result.status < 200 || result.status >= 300) {
                return sendJSON(res, 502, {
                    error: "UPSTREAM_ERROR"
                });
            }

            return sendJSON(res, 200, result.data);

        } catch (error) {
            return sendJSON(res, 502, {
                error: "ONLINESIM_UNAVAILABLE"
            });
        }
    }

    // استقبال رسائل SMS
    if (req.method === "POST" &&
        WEBHOOK_SECRET &&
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

                sendJSON(res, 200, {
                    success: true,
                    message: "SMS received"
                });

            } catch (error) {
                sendJSON(res, 400, {
                    error: "Invalid JSON"
                });
            }
        });

        return;
    }

    // عرض الرسائل
    if (req.method === "GET" && path === "/messages") {
        if (!APP_SECRET ||
            req.headers.authorization !== "Bearer " + APP_SECRET) {

            return sendJSON(res, 401, {
                error: "Unauthorized"
            });
        }

        return sendJSON(res, 200, messages);
    }

    // المسار غير موجود
    return sendJSON(res, 404, {
        error: "Not found"
    });
});

server.listen(PORT, "0.0.0.0", () => {
    console.log("World Numbers Server is running on port " + PORT);
});
