import express from "express";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";
import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";

dotenv.config();
const prisma = new PrismaClient();

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*", // For testing, allow all
    methods: ["GET", "POST"],
  },
});

// --- REST API ---
app.get("/messages", async (req, res) => {
  const messages = await prisma.message.findMany({
    orderBy: { createdAt: "asc" },
  });
  res.json(messages);
});

app.post("/messages", async (req, res) => {
  const { text, username } = req.body;
  let user = await prisma.user.findUnique({ where: { username } });
  if (!user) {
    user = await prisma.user.create({ data: { username } });
  }

  const message = await prisma.message.create({
    data: { text, senderId: user.id },
  });

  
  // Emit to all socket clients
  io.emit("receiveMessage", { text, username, createdAt: message.createdAt });

  res.status(201).json(message);
});


// --- Socket.IO ---
io.on("connection", (socket) => {
  console.log("User connected: ", socket.id);

  socket.on("sendMessage", async ({ text, username }) => {
    // Save user if not exists
    let user = await prisma.user.findUnique({ where: { username } });
    if (!user) {
      user = await prisma.user.create({ data: { username } });
    }


    // Save message
    const message = await prisma.message.create({
      data: {
        text,
        senderId: user.id,
      },
    });

    io.emit("receiveMessage", { text, username, createdAt: message.createdAt }); 
  });

  socket.on("disconnect", () => {
    console.log("User disconnected: ", socket.id);
  });
});

// Start server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
