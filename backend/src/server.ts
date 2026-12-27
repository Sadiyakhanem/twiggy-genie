import mongoose from 'mongoose';
import { app } from './app.js';
import { getConfig } from './config.js';

const config=getConfig();
if(process.env.NODE_ENV==="production"&&!(process.env.GOOGLE_GENERATIVE_AI_API_KEY||process.env.GEMINI_API_KEY))throw Error("Missing Gemini configuration");
try {
  await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
} catch (error) {
  // Keep connection strings and credentials out of startup logs while making
  // the most common Atlas setup failures actionable.
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("isn't whitelisted") || message.includes("ip address isn't")) {
    console.error(
      "Database startup failed: MongoDB Atlas rejected this network IP. Add the current public IP as a /32 entry in Atlas Network Access, then restart.",
    );
  } else if (message.includes("authentication failed") || message.includes("bad auth")) {
    console.error(
      "Database startup failed: MongoDB rejected database authentication. Check the Atlas database user's credentials and role.",
    );
  } else if (message.includes("querysrv") || message.includes("enotfound") || message.includes("eai_again")) {
    console.error("Database startup failed: MongoDB Atlas SRV DNS resolution failed.");
  } else {
    console.error("Database startup failed: MongoDB Atlas could not be reached. Check Atlas Network Access and network connectivity.");
  }
  process.exit(1);
}
app.listen(config.PORT,()=>console.log(`API listening on ${config.PORT}`));
