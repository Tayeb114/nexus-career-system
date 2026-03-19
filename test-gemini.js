const { GoogleGenerativeAI } = require("@google/generative-ai");
require('dotenv').config();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY, { apiVersion: "v1beta" });

const model = genAI.getGenerativeModel({ model: "gemini-flash-latest" }, { apiVersion: "v1beta" });


async function main() {
  console.log("Using API Key:", process.env.GEMINI_API_KEY ? "EXISTS" : "MISSING");
  try {
    const result = await model.generateContent("Say hello");
    console.log("Response:", result.response.text());
  } catch (error) {
    console.error("API ERROR:", error.message);
    console.error("Status:", error.status);
  }
}
main();
