export function errorHandler(err, _req, res, _next) {
    if (err.name === "ValidationError") {
        return res.status(400).json({ error: "Validation failed. Please check your inputs." });
    }
    if (err.name === "CastError") {
        return res.status(400).json({ error: "Invalid resource identifier." });
    }
    if (err.code === 11000) {
        return res.status(409).json({ error: "A record with this value already exists." });
    }

    const status = err.statusCode || err.status || 500;
    const isServerErr = status >= 500;

    if (isServerErr && process.env.NODE_ENV !== "production") {
        console.error("[ServerError]", err.message);
    }

    res.status(status).json({
        error: isServerErr ? "An unexpected server error occurred." : err.message,
    });
}
