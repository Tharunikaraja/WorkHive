require("dotenv").config();

const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/auth.routes");
const orgRoutes = require("./routes/org.routes");
const taskRoutes = require("./routes/task.routes");
const usersRoutes = require("./routes/users.routes");
const app = express();

// middleware
app.use(cors());
app.use(express.json());

// routes
app.use("/api/auth", authRoutes);

app.use("/api/org", orgRoutes);

app.use("/api/task", taskRoutes);
app.use("/api/users", usersRoutes);
// health check
app.get("/", (req, res) => {
  res.send("🔥 WorkHive backend running");
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});