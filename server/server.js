// --- START OF FILE server.js ---

require('dotenv').config(); // Load environment variables from .env
const express = require('express');
const mongoose = require('mongoose');
const { Types } = mongoose;
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');

const Datastore = require('nedb-promises');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5000;

const JWT_SECRET = process.env.JWT_SECRET || 'offline_secret_key_12345';


app.use(cors({
    origin: '*', 
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  }));
app.use(express.json());

app.use((req, res, next) => {
    console.log(`[INCOMING REQUEST] ${req.method} ${req.url}`);
    next();
});

// In-memory store for active game sessions. Game state is volatile and resets on server restart.
const activeGames = new Map();

let availableVouchers = {}; // This will hold all voucher codes in memory

const fs = require('fs');
const crypto = require('crypto');


  const { execSync } = require('child_process');
  let globalUserDataPath = null;
  const SECRET_KEY = 'YourSuperSecretKeyForBingoApp123'; 
  const { machineIdSync } = require('node-machine-id'); // Add this


  const HOME_DIR = process.env.USERPROFILE || process.env.HOME;
  const GLOBAL_BLACKLIST_PATH = path.join(HOME_DIR, '.bng_sys_security_log.dat');
 
  function isVoucherBlacklisted(voucherCode) {
      try {
          if (!fs.existsSync(GLOBAL_BLACKLIST_PATH)) return false;
          const content = fs.readFileSync(GLOBAL_BLACKLIST_PATH, 'utf8');
          // We hash the code so even if they find the file, they can't read the codes
          const voucherHash = crypto.createHash('sha256').update(voucherCode).digest('hex');
          return content.includes(voucherHash);
      } catch (e) { return false; }
  }
 
  function blacklistVoucher(voucherCode) {
      try {
          const voucherHash = crypto.createHash('sha256').update(voucherCode).digest('hex');
          // Append the hash to the file
          fs.appendFileSync(GLOBAL_BLACKLIST_PATH, voucherHash + '\n');
          // Command to hide the file on Windows so user can't find it easily
          try { execSync(`attrib +h "${GLOBAL_BLACKLIST_PATH}"`); } catch(e){}
      } catch (e) { console.error("Security Log Error:", e); }
  }

  // Define Encrypt Function Globally
  const encrypt = (text) => {
      try {
           const iv = crypto.randomBytes(16);
          const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(SECRET_KEY), iv);
          let encrypted = cipher.update(text);
          encrypted = Buffer.concat([encrypted, cipher.final()]);
          return iv.toString('hex') + ':' + encrypted.toString('hex');
      } catch (e) { return text; }
  };

  // Define Decrypt Function Globally
  const decrypt = (text) => {
      try {
          const parts = text.split(':');
          if (parts.length < 2) return text; 
          const iv = Buffer.from(parts.shift(), 'hex');
          const encryptedText = Buffer.from(parts.join(':'), 'hex');
          const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(SECRET_KEY), iv);
          let decrypted = decipher.update(encryptedText);
          decrypted = Buffer.concat([decrypted, decipher.final()]);
          return decrypted.toString();
      } catch (e) { return text; }
  };


const FIXED_BINGO_CARDS = {
    // Transcribed from the first set of screenshots (Board 1-8)
     // Transcribed from the first set of screenshots (Board 1-8)
    "1": "B15-2-7-14-11-I22-27-17-18-24-N37-41-39-36-38-G56-52-57-59-58-O65-68-67-73-63", // Board 1
    "2": "B11-12-6-13-8-I26-22-18-28-23-N43-39-39-33-40-G59-51-56-52-47-O75-62-65-66-71", // Board 2
    "3": "B13-5-6-9-10-I17-18-16-27-19-N44-35-39-45-34-G55-50-54-51-57-O75-64-68-70-61", // Board 3
    "4": "B6-13-7-3-12-I20-25-23-16-19-N38-43-39-32-31-G51-56-48-47-52-O66-69-74-68-62", // Board 4
    "5": "B14-2-11-15-6-I30-29-17-25-20-N31-41-39-38-37-G57-60-54-46-52-O61-62-66-63-74", // Board 5
    "6": "B15-10-6-9-7-I18-29-27-25-23-N39-42-39-36-44-G47-48-54-49-57-O73-61-72-63-67", // Board 6 (Corrected G column, and N39 placeholder)
    "7": "B1-2-3-5-8-I20-21-28-24-16-N37-34-39-41-44-G55-49-56-59-47-O74-66-63-65-67", // Board 7 (N39 placeholder)
    "8": "B5-1-11-14-3-I28-23-18-16-26-N32-33-39-42-36-G60-58-56-49-51-O64-74-72-71-61", // Board 8 (Note: I column has duplicate 26 per screenshot, N39 placeholder)

    // Transcribed from the subsequent screenshots (Board 9-125, specific numbers only)
    "9": "B5-7-1-9-15-I20-28-17-27-26-N35-43-39-32-31-G53-59-56-51-60-O73-74-66-70-69", // Board 9
    "10": "B2-6-7-10-1-I20-29-27-21-25-N41-39-39-36-37-G48-46-55-60-49-O75-68-63-61-67", // Board 10 (N39 placeholder)
    "11": "B5-8-15-14-1-I20-16-26-17-23-N31-33-39-37-36-G51-56-54-55-50-O61-62-71-75-64", // Board 11 (N39 placeholder)
    "12": "B15-13-6-7-1-I23-18-28-24-30-N41-31-39-39-33-G60-52-54-49-53-O63-72-67-68-70", // Board 12 (Note: I column has duplicate 19 per screenshot, N39 placeholder)
    "13": "B7-15-3-6-5-I27-28-19-18-30-N41-43-39-31-33-G48-60-59-49-46-O70-72-62-64-66", // Board 13 (N39 placeholder)
    "14": "B5-3-11-4-8-I19-28-18-29-26-N37-32-39-36-35-G53-54-57-50-55-O64-65-63-70-67", // Board 14 (N39 placeholder)
    "15": "B5-2-6-11-3-I26-30-24-20-19-N43-34-39-35-39-G59-52-56-49-47-O66-70-62-65-74", // Board 15 (N39 placeholder, also N39 appears twice as placeholder)
    "16": "B5-12-9-7-6-I20-19-17-29-16-N32-40-39-45-41-G50-55-60-47-49-O61-75-72-66-63", // Board 16 (N39 placeholder)
    "17": "B7-6-11-9-5-I25-21-16-18-23-N36-40-39-44-35-G49-57-51-52-59-O67-61-66-70-63", // Board 17 (N39 placeholder)
    "18": "B11-1-15-3-9-I28-27-25-26-23-N39-41-39-43-34-G58-53-49-52-50-O70-68-67-63-75", // Board 18 (N39 placeholder)
    "19": "B13-4-8-9-10-I29-24-30-21-16-N44-41-39-40-39-G53-48-49-52-55-O73-62-66-68-65", // Board 19 (N39 placeholder)
    "20": "B10-4-15-6-13-I24-20-23-18-16-N40-44-39-39-35-G59-47-50-54-48-O65-75-67-70-68", // Board 20 (N39 placeholder)
    "21": "B12-14-15-8-11-I17-23-20-30-27-N41-42-39-33-37-G47-55-50-59-57-O71-70-72-73-68", // Board 21 (N39 placeholder)
    "22": "B12-7-11-9-8-I18-25-23-19-22-N44-40-39-35-37-G49-56-50-55-51-O64-71-62-69-73", // Board 22 (N39 placeholder)
    "23": "B12-13-2-6-11-I27-24-20-28-23-N39-36-39-42-33-G47-49-55-58-59-O71-65-73-75-69", // Board 23 (N39 placeholder)
    "24": "B9-6-2-12-15-I24-26-29-23-21-N40-39-39-35-45-G54-60-56-48-52-O69-63-74-72-65", // Board 24 (N39 placeholder)
    "25": "B13-10-6-1-4-I28-30-18-27-25-N44-43-39-39-34-G58-49-60-52-56-O73-67-63-61-69", // Board 25 (N39 placeholder)
    "26": "B12-4-11-3-1-I27-29-26-24-21-N41-34-39-33-31-G50-51-46-60-58-O65-69-71-70-63", // Board 26 (N39 placeholder)
    "27": "B9-13-6-11-5-I26-18-27-16-29-N45-31-39-42-35-G47-51-59-60-46-O74-68-63-69-73", // Board 27 (N39 placeholder)
    "28": "B7-13-3-14-6-I25-28-29-16-20-N42-43-39-33-34-G55-46-59-60-50-O74-67-70-68-72", // Board 28 (N39 placeholder)
    "29": "B4-8-1-7-10-I29-28-17-22-23-N44-37-39-42-35-G50-51-52-57-53-O61-66-68-70-71", // Board 29 (N39 placeholder)
    "30": "B3-15-12-13-6-I27-28-16-26-20-N39-33-39-32-41-G56-53-58-54-51-O65-75-62-71-61", // Board 30 (N39 placeholder)
    "31": "B5-9-4-3-6-I16-23-26-20-25-N35-42-39-45-44-G49-60-56-50-54-O70-68-73-61-74", // Board 31 (N39 placeholder)
    "32": "B7-14-8-1-9-I24-16-29-21-17-N44-42-39-34-33-G58-60-46-59-49-O69-72-74-62-75", // Board 32 (N39 placeholder)
    "33": "B14-7-12-9-13-I26-18-25-20-19-N33-44-39-45-42-G47-55-52-56-51-O69-67-65-73-62", // Board 33 (N39 placeholder)
    "34": "B11-3-15-13-2-I16-17-27-25-24-N33-38-39-36-32-G56-58-50-57-52-O74-73-67-66-65", // Board 34 (N39 placeholder)
    "35": "B8-1-11-3-5-I20-23-19-28-27-N35-38-39-43-41-G50-53-51-56-59-O70-73-68-67-63", // Board 35 (N39 placeholder)
    "36": "B15-3-4-8-13-I20-18-28-24-22-N42-44-39-39-31-G51-47-60-49-56-O70-67-74-73-75", // Board 36 (N39 placeholder)
    "37": "B12-1-4-8-6-I27-22-24-21-20-N44-37-39-43-41-G55-51-57-53-54-O69-63-64-71-70", // Board 37 (N39 placeholder)
    "38": "B10-1-2-6-8-I21-18-19-27-29-N32-41-39-37-35-G49-48-60-53-55-O74-75-62-67-68", // Board 38 (N39 placeholder)
    "39": "B14-5-7-2-9-I23-28-30-22-19-N45-38-39-32-31-G60-52-59-54-56-O63-72-62-67-70", // Board 39 (N39 placeholder)
    "40": "B1-4-9-3-6-I29-23-30-20-24-N36-33-39-45-42-G52-47-60-55-46-O66-73-63-69-74", // Board 40 (N39 placeholder)
    
    "41": "B1-6-13-5-3-I23-22-19-28-27-N31-37-39-42-38-G60-50-58-54-47-O69-70-75-64-66", // Board 41 (N39 placeholder)
    "42": "B15-1-4-5-8-I16-22-30-26-25-N45-41-39-44-31-G60-54-56-51-48-O67-70-62-75-71", // Board 42 (N39 placeholder)
    "43": "B11-5-7-1-15-I17-23-25-26-30-N35-38-39-44-41-G48-52-51-53-46-O62-75-63-73-65", // Board 43 (N39 placeholder)
    "44": "B12-8-7-1-5-I19-16-26-17-29-N44-42-39-45-38-G46-48-56-58-54-O61-71-67-64-74", // Board 44 (N39 placeholder)
    "45": "B7-10-14-8-6-I16-20-27-17-19-N42-35-39-33-32-G52-57-58-55-59-O64-72-59-63-61", // Board 45 (N39 placeholder)
    "46": "B8-10-9-11-4-I19-24-30-18-25-N45-35-39-44-31-G57-49-53-51-48-O69-62-66-65-68", // Board 46 (N39 placeholder)
    "47": "B14-11-10-4-7-I29-20-17-25-23-N38-35-39-44-37-G53-58-59-56-49-O66-74-61-75-64", // Board 47 (N39 placeholder)
    "48": "B14-7-8-10-9-I22-23-29-24-25-N45-44-39-34-38-G53-59-52-55-54-O67-74-68-70-71", // Board 48 (N39 placeholder)
    "49": "B1-7-8-12-10-I24-29-23-27-18-N35-40-39-32-39-G59-50-57-48-54-O64-73-75-61-62", // Board 49 (N39 placeholder)
    "50": "B13-15-8-3-5-I27-17-30-21-25-N32-31-39-34-37-G57-46-55-60-53-O74-65-63-70-66", // Board 50 (N39 placeholder)
   
   
    "51": "B15-14-9-11-4-I16-30-20-25-26-N43-32-39-44-34-G56-49-51-52-48-O63-65-62-69-70", // Board 51 (N39 placeholder)
    "52": "B2-3-11-5-7-I21-19-24-16-17-N35-41-39-34-39-G59-58-54-53-47-O68-67-62-65-63", // Board 52 (N39 placeholder, and N39 placeholder appears multiple times)
    "53": "B9-1-2-5-6-I28-29-27-23-30-N40-31-39-41-45-G51-46-50-47-53-O71-75-64-66-72", // Board 53 (N39 placeholder)
    "54": "B13-2-3-6-5-I20-21-28-16-17-N34-44-39-43-38-G47-58-48-50-51-O63-73-62-66-65", // Board 54 (N39 placeholder)
    "55": "B14-8-1-5-11-I16-23-19-18-21-N45-43-39-41-34-G56-47-57-52-46-O75-69-74-72-68", // Board 55 (N39 placeholder)
    "56": "B1-5-7-12-15-I25-30-21-24-17-N36-43-39-34-40-G60-50-55-51-49-O74-72-69-71-63", // Board 56 (N39 placeholder)
    "57": "B10-2-3-7-9-I23-20-22-30-19-N33-40-39-44-31-G60-56-59-53-58-O69-75-68-65-61", // Board 57 (N39 placeholder)
    "58": "B2-5-13-11-1-I30-21-20-23-29-N32-35-39-39-44-G46-51-50-54-57-O62-63-64-66-73", // Board 58 (N39 placeholder)
    "59": "B13-1-4-7-5-I19-25-18-21-30-N39-37-39-44-41-G52-50-55-47-49-O71-74-61-64-66", // Board 59 (N39 placeholder)
    "60": "B4-2-14-7-10-I22-18-26-21-20-N36-37-39-42-31-G49-60-59-57-46-O61-63-65-73-75", // Board 60 (N39 placeholder)
    "61": "B12-8-6-1-9-I25-23-18-16-24-N37-43-39-44-32-G57-53-46-48-56-O69-65-72-62-68", // Board 61 (N39 placeholder)
    "62": "B1-7-15-11-3-I20-28-30-17-22-N31-36-39-37-44-G54-60-47-53-58-O69-68-74-67-72", // Board 62 (N39 placeholder)
    "63": "B3-13-6-9-10-I17-21-20-19-26-N40-42-39-34-45-G46-52-56-47-53-O73-63-69-71-68", // Board 63 (N39 placeholder)
    "64": "B12-3-4-6-9-I19-21-22-26-20-N38-34-39-33-42-G50-52-48-58-57-O66-71-72-62-64", // Board 64 (N39 placeholder)
    "65": "B13-5-8-9-11-I16-25-26-27-22-N31-37-39-43-44-G58-60-47-49-51-O75-62-64-66-68", // Board 65 (N39 placeholder)
    "66": "B11-7-1-10-4-I25-27-23-24-16-N37-40-39-45-39-G59-47-52-49-60-O72-67-69-66-63", // Board 66 (N39 placeholder)
    "67": "B12-13-6-5-11-I27-26-21-24-23-N42-39-39-33-36-G47-54-50-58-56-O61-72-74-69-70", // Board 67 (N39 placeholder)
    "68": "B7-15-11-4-13-I30-29-27-26-22-N35-33-39-37-31-G59-60-51-52-55-O62-67-71-73-66", // Board 68 (N39 placeholder)
    "69": "B15-5-7-6-9-I18-20-22-26-28-N34-40-39-35-42-G49-51-56-58-52-O68-61-69-62-70", // Board 69 (N39 placeholder)
    "70": "B7-8-10-12-14-I29-23-24-17-18-N43-33-39-39-36-G58-47-48-52-56-O67-68-69-73-62", // Board 70 (N39 placeholder)
    
    "71": "B2-3-8-6-9-I30-16-26-23-19-N31-36-39-33-45-G47-53-56-58-50-O73-71-68-75-63", // Board 71 (N39 placeholder)
    "72": "B2-11-8-7-1-I23-28-21-27-19-N42-40-39-44-35-G47-53-57-55-48-O73-70-64-66-72", // Board 72 (N39 placeholder)
    "73": "B14-7-13-10-3-I18-24-30-25-22-N37-31-39-43-38-G60-51-55-58-56-O62-63-71-74-64", // Board 73 (N39 placeholder)
    "74": "B10-6-15-5-7-I19-23-16-22-17-N39-35-39-34-44-G53-47-57-52-60-O65-72-74-73-61", // Board 74 (N39 placeholder)
    "75": "B10-1-3-9-4-I27-29-17-19-24-N41-35-39-32-39-G57-51-54-47-58-O73-62-64-65-69", // Board 75 (N39 placeholder)
    "76": "B14-15-2-5-7-I30-29-19-21-23-N31-34-39-39-41-G47-60-59-54-55-O62-63-68-70-69",
    "77": "B15-11-10-8-9-I22-23-29-18-20-N38-37-39-39-36-G49-52-47-56-60-O67-72-71-66-63", // Board 77
    "78": "B13-4-3-10-5-I18-17-20-29-28-N34-41-39-32-40-G53-52-59-54-50-O68-61-64-65-73", // Board 78
    "79": "B3-2-12-4-6-I26-30-19-22-21-N39-42-39-38-40-G46-57-58-59-52-O71-61-66-67-62", // Board 79
    "80": "B2-12-15-7-3-I23-18-20-22-16-N45-36-39-34-42-G53-58-48-52-46-O70-64-63-71-72", // Board 80
    
    "81": "B13-9-11-4-6-I28-19-23-30-16-N43-37-39-44-38-G48-57-56-51-46-O74-68-61-67-75", // Board 81
    "82": "B11-2-7-6-12-I23-28-27-20-30-N40-45-39-38-35-G56-47-59-51-46-O68-72-73-63-74", // Board 82
    "83": "B5-11-1-4-10-I26-18-28-21-23-N45-43-39-41-38-G56-49-52-57-54-O70-74-66-68-69", // Board 83
    "84": "B3-7-12-9-13-I27-18-25-20-19-N45-44-39-40-42-G52-55-58-56-51-O73-67-65-70-62", // Board 84
    "85": "B7-5-11-4-13-I30-29-27-26-22-N35-33-39-37-31-G54-60-51-52-59-O62-67-71-73-66", // Board 85
    "86": "B7-9-13-15-14-I22-28-19-16-29-N38-44-39-36-40-G56-46-59-57-50-O74-67-73-61-65", // Board 86
    "87": "B12-1-7-8-6-I16-20-19-26-24-N37-40-39-33-38-G58-48-50-56-54-O73-75-70-67-63", // Board 87
    "88": "B7-10-15-2-3-I24-18-17-28-22-N41-44-39-34-31-G54-49-58-57-53-O70-75-73-67-71", // Board 88
    "89": "B7-10-15-1-5-I18-29-16-24-23-N38-42-39-43-33-G50-59-56-49-48-O69-74-70-73-65", // Board 89
    "90": "B2-6-11-15-1-I24-21-19-27-28-N40-43-39-34-35-G50-60-58-47-51-O62-63-64-69-73", // Board 90
   
   
    "91": "B12-6-8-11-7-I17-19-21-25-26-N33-42-39-34-43-G52-57-60-55-46-O61-69-75-68-71", // Board 91
    "92": "B6-12-8-7-2-I23-24-30-20-21-N39-40-39-42-36-G56-58-48-49-51-O75-66-68-62-70", // Board 92
    "93": "B15-14-2-5-4-I23-30-29-21-20-N36-41-39-40-37-G52-59-55-54-58-O71-68-75-63-70", // Board 93
    "94": "B8-1-4-7-6-I28-29-20-19-16-N42-44-39-32-34-G49-54-60-50-47-O71-73-63-65-67", // Board 94
    "95": "B15-5-13-2-8-I24-20-30-23-27-N37-35-39-40-39-G46-52-56-47-60-O63-67-74-75-66", // Board 95
    "96": "B6-14-13-3-5-I21-25-27-24-29-N36-45-39-35-43-G57-46-48-59-54-O63-61-66-65-62", // Board 96
    "97": "B8-9-12-3-1-I24-30-23-19-18-N38-34-39-37-39-G53-47-49-59-56-O71-69-70-68-63", // Board 97
    "98": "B8-13-3-6-5-I16-29-21-26-24-N37-36-39-33-45-G57-54-56-52-59-O68-63-67-70-73", // Board 98
    "99": "B12-10-4-6-1-I28-21-16-22-27-N36-45-39-39-40-G51-50-60-56-49-O68-74-70-72-63", // Board 99
    "100": "B2-5-7-6-4-I26-19-22-28-27-N36-45-39-38-37-G60-56-47-55-57-O67-66-69-63-62", // Board 100
    
    "101": "B8-14-3-2-5-I24-19-25-16-26-N39-36-39-35-34-G53-58-59-47-50-O68-72-61-63-75", // Board 101
    "102": "B14-13-4-8-3-I22-20-24-18-26-N33-37-39-35-34-G53-47-57-52-49-O70-63-67-69-71", // Board 102
    "103": "B9-10-3-14-2-I25-16-24-20-17-N39-35-39-38-40-G54-48-50-60-57-O61-70-71-69-64", // Board 103
    "104": "B14-6-2-7-12-I21-19-27-16-17-N34-38-39-43-45-G59-48-52-46-55-O63-65-73-66-72", // Board 104
    "105": "B9-10-7-3-11-I26-24-30-19-16-N35-34-39-36-37-G50-51-47-46-48-O65-69-66-62-67", // Board 105
    "106": "B7-6-10-5-11-I27-25-30-23-16-N33-45-39-44-38-G54-52-49-57-59-O62-66-73-67-71", // Board 106
     "107": "B1-9-7-15-6-I16-18-19-30-27-N33-42-39-36-31-G46-51-57-48-60-O75-61-71-62-67", // Board 107    
      "108": "B10-15-12-3-13-I22-16-24-30-21-N43-42-39-31-37-G49-56-55-50-52-O70-63-69-74-67", // Board 108
     "109": "B14-10-11-12-13-I25-27-30-22-17-N32-43-39-34-38-G48-52-55-56-58-O61-64-66-68-70", // Board 109
    "110": "B14-11-1-2-5-I29-23-18-22-26-N37-40-39-36-39-G51-57-52-47-56-O66-65-75-74-62",


    "111": "B8-5-9-1-11-I18-19-29-25-20-N39-35-39-38-42-G48-55-57-60-46-O70-66-72-63-67", // Board 111 (N39 placeholder)
    "112": "B2-7-10-14-1-I23-19-29-25-30-N44-32-39-34-42-G49-50-57-59-46-O63-66-67-72-75",
    "113": "B1-4-6-5-3-I28-27-26-16-20-N45-41-39-32-31-G48-46-51-56-55-O65-64-68-69-61", // Board 113
    "114": "B12-13-15-3-5-I28-27-17-19-21-N44-32-39-37-41-G60-58-57-52-53-O75-61-66-68-69", // Board 114
      "115": "B10-8-1-15-6-I26-28-16-25-18-N41-37-39-45-39-G52-58-56-46-47-O75-66-74-68-63", // Board 115
    "116": "B8-4-2-3-13-I25-21-23-28-27-N38-36-39-43-35-G54-58-52-48-59-O69-62-73-74-70", // Board 116
 "117": "B2-4-5-8-3-I28-27-17-24-22-N32-39-39-40-41-G50-58-52-60-51-O72-61-62-66-64", // Board 117
    "118": "B2-9-1-13-5-I24-27-30-29-28-N31-44-39-35-33-G57-59-50-56-58-O61-68-63-75-64", // Board 118
    "119": "B2-12-3-1-8-I30-25-17-29-20-N42-25-39-43-31-G56-57-55-54-48-O67-66-71-70-72", // Board 119
    "120": "B4-12-13-15-8-I24-30-17-19-21-N34-41-39-42-33-G57-47-55-53-59-O64-69-74-73-63", // Board 120
    "121": "B13-5-3-15-1-I17-23-20-16-28-N33-39-39-38-37-G57-55-53-49-58-O61-63-70-71-69", // Board 121
    "122": "B8-10-4-3-13-I26-18-20-21-23-N32-42-39-36-37-G46-56-58-55-50-O69-65-72-66-61", // Board 122
    "123": "B4-7-3-15-2-I26-29-22-25-28-N41-32-39-42-33-G53-52-47-46-51-O74-62-70-73-61", // Board 123
    "124": "B4-13-9-3-6-I21-23-17-28-29-N34-35-39-38-45-G49-56-50-52-57-O73-75-63-66-72", // Board 124 (N39 placeholder)
    "125": "B4-13-9-3-6-I21-23-17-28-29-N34-35-39-36-45-G49-56-50-52-57-O73-75-63-66-72", // Board 125
     "126": "B11-6-4-10-1-I16-25-24-22-21-N37-38-39-44-40-G50-60-53-54-49-O74-72-65-73-63", // Board 126
      "127": "B3-11-2-9-14-I19-26-18-21-25-N36-32-39-41-35-G53-49-56-54-55-O71-74-70-62-63", // Board 127
"128": "B7-8-9-12-4-I17-29-22-30-18-N42-31-39-40-36-G46-58-48-53-60-O71-65-69-62-67", // Board 128
     "129": "B13-6-8-5-9-I16-20-30-17-19-N44-41-39-43-32-G47-55-59-51-46-O73-63-69-75-72", // Board 129
     "130": "B8-9-14-1-15-I27-18-22-25-29-N44-36-39-31-35-G60-48-54-59-55-O71-67-65-74-69", // Board 130
    "131": "B6-15-4-7-9-I22-18-20-28-27-N35-39-39-42-43-G51-55-50-47-53-O74-73-65-70-69", // Board 131
    "132": "B12-4-5-1-8-I22-17-26-27-24-N34-43-39-31-45-G57-55-48-50-58-O66-73-69-68-72", // Board 132
 "133": "B11-10-5-2-3-I17-29-26-16-18-N42-33-39-37-41-G55-59-51-58-50-O66-74-69-73-71", // Board 133
    "134": "B11-10-4-3-5-I20-28-27-23-26-N37-43-39-34-42-G57-46-51-60-47-O72-75-68-70-63", // Board 134
     "135": "B15-13-2-5-14-I29-19-17-30-27-N43-37-39-45-41-G47-49-56-48-54-O66-61-68-73-67", // Board 135
    "136": "B8-3-5-14-9-I17-22-28-30-18-N43-38-39-39-45-G49-55-57-48-51-O61-65-69-75-67", // Board 136
    "137": "B8-4-7-13-2-I25-29-18-16-27-N32-41-39-44-45-G47-60-52-46-58-O66-67-63-69-71", // Board 137
    "138": "B11-6-8-12-7-I22-20-27-28-19-N45-44-39-33-35-G47-63-58-49-50-O61-70-75-63-68", // Board 138
    "139": "B1-15-10-11-3-I26-17-23-19-16-N39-42-39-40-41-G59-50-57-51-49-O69-74-68-72-63", // Board 139
   
    "140": "B7-15-6-10-2-I27-30-20-23-25-N38-33-39-31-34-G53-52-46-57-47-O75-67-72-63-74",
    "141": "B11-1-2-9-7-I26-23-18-21-24-N34-44-39-33-38-G53-46-50-58-47-O74-64-61-69-71",
    "142": "B15-13-2-14-9-I17-20-21-19-23-N32-31-39-43-39-G52-58-47-54-46-O75-63-67-70-68", // N39 appears twice, once for the actual number, once for the free space placeholder
    "143": "B12-10-7-8-9-I22-29-19-18-30-N42-38-39-44-43-G54-57-58-55-46-O71-64-69-61-62",    
    "144": "B13-7-10-4-12-I18-20-24-16-23-N36-37-39-42-31-G46-58-48-53-55-O68-70-62-65-73",
    "145": "B11-15-2-12-9-I21-25-17-30-23-N43-42-39-40-32-G58-55-54-49-46-O67-71-73-66-61",
    "146": "B9-8-2-12-15-I23-19-17-29-22-N40-39-39-34-45-G55-48-50-49-59-O74-69-66-75-63", // N39 appears twice, once for the actual number, once for the free space placeholder
    "147": "B10-9-4-2-15-I25-29-24-18-28-N42-35-39-40-33-G55-46-52-57-50-O67-70-61-71-64",
    "148": "B5-15-2-10-12-I23-25-28-20-29-N34-33-39-44-32-G59-48-59-46-49-O61-62-73-72-68", // G59 appears twice
    "149": "B14-13-5-9-8-I29-28-20-26-17-N38-42-39-31-45-G60-47-48-49-59-O70-71-65-68-72",
    "150": "B6-7-1-5-14-I18-16-19-22-30-N42-41-39-34-39-G53-55-48-56-51-O68-75-74-69-65",
};


const generateBingoCard = (slipId) => {
    const cardString = FIXED_BINGO_CARDS[String(slipId)]; // Ensure slipId is treated as a string key
    if (!cardString) {
        console.error(`Error: No fixed bingo card found for slipId: ${slipId}. Please ensure it's defined in FIXED_BINGO_CARDS.`);
        return null; // Return null to indicate failure to find a card
    }
    return cardString;
};


// const generateBingoCard = (slipId) => {
//     const card = {};
//     const columns = ['B', 'I', 'N', 'G', 'O'];
//     const ranges = { B: [1, 15], I: [16, 30], N: [31, 45], G: [46, 60], O: [61, 75] };
//     const cardParts = []; // To build the string correctly in the expected format

//     columns.forEach(col => {
//         const nums = [];
//         while (nums.length < 5) {
//             const num = Math.floor(Math.random() * (ranges[col][1] - ranges[col][0] + 1)) + ranges[col][0];
//             if (!nums.includes(num)) {
//                 nums.push(num);
//             }
//         }
//         nums.sort((a, b) => a - b); // Ensure numbers within each column are sorted

//         // The first number of each column should be prefixed with its letter
//         cardParts.push(`${col}${nums[0]}`);
//         // The remaining numbers in the column are just numbers
//         for(let i = 1; i < nums.length; i++) {
//             cardParts.push(nums[i].toString());
//         }
//     });
//     return cardParts.join('-'); // Join all parts with hyphens
// };






let User, Transaction, CashierConfig, CommissionTier, UsedVoucher ; // Use let instead of const

// THE "SWITCH": We check for an environment variable that we will set in Electron.
if (process.env.IS_ELECTRON_APP) {
  // --- OFFLINE MODE (ELECTRON) ---
  console.log('SERVER: Running in OFFLINE mode. Using local NeDB database.');

  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '..', 'data');
  console.log(`SERVER: Database files will be stored in: ${dbPath}`);

  // We are not using Mongoose models here. We are creating NeDB datastores.
  // Their names MUST match the Mongoose model names for consistency.
  User = Datastore.create({ filename: path.join(dbPath, 'users.db'), autoload: true });
  Transaction = Datastore.create({ filename: path.join(dbPath, 'transactions.db'), autoload: true });
  CashierConfig = Datastore.create({ filename: path.join(dbPath, 'config.db'), autoload: true });
  CommissionTier = Datastore.create({ filename: path.join(dbPath, 'commissionTiers.db'), autoload: true });
 UsedVoucher = Datastore.create({ filename: path.join(dbPath, 'usedVouchers.db'), autoload: true });
  // NeDB is schemaless, so we don't define schemas here.

// --- In server.cjs, REPLACE the entire loadVouchers function with this FINAL version ---

function loadVouchers() {
  console.log("[Server] Attempting to load and decrypt vouchers...");
  const SECRET_KEY = 'YourSuperSecretKeyForBingoApp123'; // Your correct 32-character key

  try {

    let encryptedVoucherPath;

    // 1. Check if we are running inside the built Electron App
    if (process.env.IS_ELECTRON_APP && process.resourcesPath) {
        // Look in the 'resources/server' folder (external to the locked app)
        // This is where 'extraResources' puts files
        const prodPath = path.join(process.resourcesPath, 'server', 'vouchers.enc');
        
        if (fs.existsSync(prodPath)) {
            encryptedVoucherPath = prodPath;
            console.log("[Server] Found vouchers in Production Resources path.");
        } else {
            // Fallback to internal path if external missing
            encryptedVoucherPath = path.join(__dirname, 'vouchers.enc');
        }
    } else {
        // 2. Development Mode (Standard path)
        encryptedVoucherPath = path.join(__dirname, 'vouchers.enc');
    }
    // --- END OF CHANGE ---

    if (!fs.existsSync(encryptedVoucherPath)) {
        console.error("  [FATAL] Step 1 FAILED: 'vouchers.enc' file not found at path:", encryptedVoucherPath);
        return;
    }
    console.log("  [OK] Step 1: Found 'vouchers.enc' file.");

    const fileContent = fs.readFileSync(encryptedVoucherPath, 'utf8');
    const data = JSON.parse(fileContent);
    const iv = Buffer.from(data.iv, 'hex');
    const encryptedText = Buffer.from(data.encryptedData, 'hex');

    let decrypted;
    try {
        // --- THIS IS THE CRITICAL FIX ---
        // The algorithm is 'aes-256-cbc', not 'aes-265-cbc'.
        const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(SECRET_KEY), iv);
        // --- END OF FIX ---
        
        decrypted = decipher.update(encryptedText);
        decrypted = Buffer.concat([decrypted, decipher.final()]);
    } catch (decryptionError) {
        console.error("  [FATAL] Step 5 FAILED: Decryption failed. This is almost always due to a SECRET_KEY mismatch or a corrupt file.", decryptionError);
        return;
    }
    
    availableVouchers = JSON.parse(decrypted.toString());
    console.log(`  [SUCCESS] Loaded ${Object.keys(availableVouchers).length} voucher codes into memory.`);

  } catch (error) {
    console.error("[Server] An unexpected error occurred in loadVouchers:", error);
  }
}
  
  loadVouchers(); // Call the function to load codes on startup
  // --- END OF NEW VOUCHER CODE ---



} else {
  // --- ONLINE MODE (RENDER.COM) ---
  console.log('SERVER: Running in ONLINE mode. Connecting to MongoDB.');

  // 1. Connect to MongoDB
  mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log('MongoDB connected successfully!'))
    .catch(err => console.error('MongoDB connection error:', err));

  // 2. Define all your Mongoose schemas and models ONLY for online mode.
  const userSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['admin', 'retail'], default: 'retail' },
    isActive: { type: Boolean, default: true },
    useTieredCommission: { type: Boolean, default: true }
  });

  // This password hashing hook only works with Mongoose
  userSchema.pre('save', async function(next) {
    if (this.isModified('password')) {
      this.password = await bcrypt.hash(this.password, 10);
    }
    next();
  });

  const cashierConfigSchema = new mongoose.Schema({
    game_type: { type: String, required: true, unique: true },
    betAmount: { type: Number, default: 10 },
    houseEdge: { type: Number, default: 15 },
    winningPattern: { type: String, default: 'anyLine' },
  });

 const transactionSchema = new mongoose.Schema({ // <--- Corrected
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    username: { type: String, required: true },
    gameId: { type: String },
    slipId: String,
    type: { type: String, enum: ['deposit', 'bet', 'win', 'withdrawal', 'cancellation', 'deactivation_charge', 'commission_charge'], required: true },
    amount: { type: Number, required: true },
    timestamp: { type: Date, default: Date.now },
});
  
  // You will need to add your commissionTierSchema here as well
  const commissionTierSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    label: { type: String, required: true },
    min: { type: Number, required: true },
    max: { type: Number, required: true },
    percentage: { type: Number, default: 0 }
  });

  // 3. Compile the models from the schemas
  User = mongoose.model('User', userSchema);
  Transaction = mongoose.model('Transaction', transactionSchema);
  CashierConfig = mongoose.model('CashierConfig', cashierConfigSchema);
  CommissionTier = mongoose.model('CommissionTier', commissionTierSchema);
}


// --- Helper Functions ---
const getBingoLetter = (num) => {
  if (num >= 1 && num <= 15) return 'B';
  if (num >= 16 && num <= 30) return 'I';
  if (num >= 31 && num <= 45) return 'N';
  if (num >= 46 && num <= 60) return 'G';
  if (num >= 61 && num <= 75) return 'O';
  return '';
};


// + Add this function to generate a natural, balanced Bingo number queue
// + Replace generateBalancedNumberQueue with this improved version
function generateBalancedNumberQueue() {
  // 1. Generate columns
  const B = Array.from({ length: 15 }, (_, i) => i + 1);
  const I = Array.from({ length: 15 }, (_, i) => i + 16);
  const N = Array.from({ length: 15 }, (_, i) => i + 31);
  const G = Array.from({ length: 15 }, (_, i) => i + 46);
  const O = Array.from({ length: 15 }, (_, i) => i + 61);

  // 2. Shuffle each column
  const shuffle = arr => arr.sort(() => Math.random() - 0.5);
  const shuffledB = shuffle(B);
  const shuffledI = shuffle(I);
  const shuffledN = shuffle(N);
  const shuffledG = shuffle(G);
  const shuffledO = shuffle(O);

  // 3. Interleave in shuffled blocks (prevents clumping)
  const columns = [shuffledB, shuffledI, shuffledN, shuffledG, shuffledO];
  const queue = [];
  let index = 0;
  while (queue.length < 75) {
    const block = [];
    for (const col of columns) {
      if (index < col.length) {
        block.push(col[index]);
      }
    }
    queue.push(...shuffle(block)); // Allows B,B or I,I occasionally
    index++;
  }

  // 4. 🔥 NEW: Apply a LOCAL (windowed) shuffle to add subtle randomness
  //    This breaks up any rhythm while preserving column balance.
  const windowSize = 7; // Shuffle within windows of 7 numbers
  for (let i = 0; i < queue.length; i += windowSize) {
    const windowEnd = Math.min(i + windowSize, queue.length);
    const window = queue.slice(i, windowEnd);
    shuffle(window);
    for (let j = 0; j < window.length; j++) {
      queue[i + j] = window[j];
    }
  }

  return queue;
}

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.sendStatus(401); // Unauthorized
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      console.error('JWT Verification FAILED:', err.message);
      return res.sendStatus(403); // Forbidden (invalid token)
    }
    req.user = user; // { userId, username, role }
    next();
  });
};

const isAdmin = (req, res, next) => {
    if (req.user && req.user.role === 'admin') {
        next();
    } else {
        res.status(403).json({ message: 'Access denied: Admin role required.' });
    }
};

// NEW HELPER FUNCTION: Get Current User Balance
// --- CORRECTED HELPER 1: getCurrentUserBalance ---
async function getCurrentUserBalance(userId) {
    if (process.env.IS_ELECTRON_APP) {
        const userTransactions = await Transaction.find({ userId: userId });
        let balance = 0;
        userTransactions.forEach(t => {
            if (['deposit', 'cancellation'].includes(t.type)) {
                balance += t.amount;
            } 
            // CORRECT: Only subtract withdrawals and the new commission charge.
            else if (['withdrawal', 'deactivation_charge', 'commission_charge'].includes(t.type)) {
                balance -= t.amount;
            }
        });
        return balance;
    } else {
        // --- ONLINE (MongoDB) LOGIC ---
        // Your original aggregate logic is efficient and correct for MongoDB.
        const objectUserId = new Types.ObjectId(userId);
        const result = await Transaction.aggregate([
            { $match: { userId: objectUserId } },
            { $group: {
                _id: null,
                totalPositive: { $sum: { $cond: [{ $in: ['$type', ['deposit', 'win', 'cancellation']] }, '$amount', 0] } },
                totalNegative: { $sum: { $cond: [{ $in: ['$type', ['bet', 'withdrawal', 'deactivation_charge']] }, '$amount', 0] } }
            } }
        ]);
        return (result[0]?.totalPositive || 0) - (result[0]?.totalNegative || 0);
    }
}


const parseBingoCardString = (cardString) => {
    console.log(`[parseBingoCardString] Parsing: "${cardString}"`);
    const parts = cardString.split('-');
    const cardMatrix = Array(5).fill(0).map(() => Array(5).fill(null));
    const colLetters = ['B', 'I', 'N', 'G', 'O'];
    let currentColumnIdx = -1;
    let numbersInCurrentColumn = 0;

    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        const firstChar = part.charAt(0);

        if (colLetters.includes(firstChar) && part.length > 1) {
            currentColumnIdx++;
            numbersInCurrentColumn = 0;
            cardMatrix[numbersInCurrentColumn][currentColumnIdx] = parseInt(part.substring(1));
        } else {
            numbersInCurrentColumn++;
            cardMatrix[numbersInCurrentColumn][currentColumnIdx] = parseInt(part);
        }
    }
    console.log('[parseBingoCardString] Resulting card matrix:', JSON.stringify(cardMatrix));
    return cardMatrix;
};

const createMarkedGrid = (playerCardMatrix, drawnNumbers) => {
    console.log('[createMarkedGrid] Player card matrix input:', JSON.stringify(playerCardMatrix));
    console.log('[createMarkedGrid] Drawn numbers input:', drawnNumbers);
    const markedGrid = Array(5).fill(0).map(() => Array(5).fill(false));
    const drawnSet = new Set(drawnNumbers);

    for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
            if (c === 2 && r === 2) { // Center Free Space (N3, 0-indexed [2][2])
                markedGrid[r][c] = true;
            } else if (playerCardMatrix[r][c] !== null && drawnSet.has(playerCardMatrix[r][c])) {
                markedGrid[r][c] = true;
            }
        }
    }
    console.log('[createMarkedGrid] Resulting marked grid:', JSON.stringify(markedGrid));
    return markedGrid;
};

const isLineMarked = (line) => {
    const result = line.every(cell => cell);
    console.log(`  [isLineMarked] Checking line: [${line.map(b => b ? 'T' : 'F').join(',')}] -> Result: ${result}`);
    return result;
};

// const checkPattern = (markedGrid, patternName, customPatternGrid = null) => {
//     console.log(`\n[checkPattern] Verifying pattern "${patternName}" for markedGrid:\n${JSON.stringify(markedGrid, null, 2)}`);
//     const isLineMarked = (line) => line.every(cell => cell);

//     const checkHorizontal = () => {
//         for (let r = 0; r < 5; r++) {
//             if (isLineMarked(markedGrid[r])) return true;
//         }
//         return false;
//     };

//     const checkVertical = () => {
//         for (let c = 0; c < 5; c++) {
//             const column = [];
//             for (let r = 0; r < 5; r++) {
//                 column.push(markedGrid[r][c]);
//             }
//             if (isLineMarked(column)) return true;
//         }
//         return false;
//     };

//     const checkDiagonalTLBR = () => {
//         const diagonal = [];
//         for (let i = 0; i < 5; i++) {
//             diagonal.push(markedGrid[i][i]);
//         }
//         return isLineMarked(diagonal);
//     };

//     const checkDiagonalTRBL = () => {
//         const diagonal = [];
//         for (let i = 0; i < 5; i++) {
//             diagonal.push(markedGrid[i][4 - i]); // row i, col 4-i
//         }
//         return isLineMarked(diagonal);
//     };

//     const checkFourCorners = () => {
//         return markedGrid[0][0] && markedGrid[0][4] &&
//                markedGrid[4][0] && markedGrid[4][4];
//     };

//     const checkXPattern = () => {
//         return checkDiagonalTLBR() && checkDiagonalTRBL();
//     };

//     const checkFullHouse = () => {
//         for (let r = 0; r < 5; r++) {
//             if (!isLineMarked(markedGrid[r])) return false;
//         }
//         return true;
//     };

//     const checkAnyTwoLines = () => {
//         const lines = []; // Collect all 12 potential lines

//         // Horizontal lines (5)
//         for (let r = 0; r < 5; r++) {
//             lines.push(markedGrid[r]);
//         }
//         // Vertical lines (5)
//         for (let c = 0; c < 5; c++) {
//             const column = [];
//             for (let r = 0; r < 5; r++) {
//                 column.push(markedGrid[r][c]);
//             }
//             lines.push(column);
//         }
//         // Diagonals (2)
//         const diagTLBR = [];
//         for (let i = 0; i < 5; i++) { diagTLBR.push(markedGrid[i][i]); }
//         lines.push(diagTLBR);

//         const diagTRBL = [];
//         for (let i = 0; i < 5; i++) { diagTRBL.push(markedGrid[i][4 - i]); }
//         lines.push(diagTRBL);

//         // Check all unique pairs of lines
//         for (let i = 0; i < lines.length; i++) {
//             for (let j = i + 1; j < lines.length; j++) { // j starts from i + 1 to avoid duplicate pairs and (line, line)
//                 if (isLineMarked(lines[i]) && isLineMarked(lines[j])) {
//                     return true;
//                 }
//             }
//         }
//         return false;
//     };

//     const checkCustomPattern = () => {
//         if (!customPatternGrid) {
//             console.error("Error: 'custom' pattern selected but no customPatternGrid provided.");
//             return false;
//         }

//         for (let r = 0; r < 5; r++) {
//             for (let c = 0; c < 5; c++) {
//                 // If the custom pattern expects a cell to be marked (true in customPatternGrid)
//                 // AND that cell is NOT marked in the player's actual markedGrid,
//                 // then the pattern is NOT met.
//                 if (customPatternGrid[r][c] && !markedGrid[r][c]) {
//                     return false;
//                 }
//                 // If customPatternGrid[r][c] is false, we don't care if markedGrid[r][c] is true or false.
//                 // This allows the player to have extra marked spots not part of the pattern and still win.
//             }
//         }
//         return true;
//     };


//     switch (patternName) {
//         case 'anyTwoLines':
//             console.log('[checkPattern] Checking "anyTwoLines" pattern.');
//             return checkAnyTwoLines();
//         case 'fullHouse':
//             console.log('[checkPattern] Checking "fullHouse" pattern.');
//             return checkFullHouse();
//         case 'horizontalLine':
//             console.log('[checkPattern] Checking "horizontalLine" pattern.');
//             return checkHorizontal();
//         case 'verticalLine':
//             console.log('[checkPattern] Checking "verticalLine" pattern.');
//             return checkVertical();
//         case 'diagonalTLBR':
//             console.log('[checkPattern] Checking "diagonalTLBR" pattern.');
//             return checkDiagonalTLBR();
//         case 'diagonalTRBL':
//             console.log('[checkPattern] Checking "diagonalTRBL" pattern.');
//             return checkDiagonalTRBL();
//         case 'fourCorners':
//             console.log('[checkPattern] Checking "fourCorners" pattern.');
//             return checkFourCorners();
//         case 'xPattern':
//             console.log('[checkPattern] Checking "xPattern" pattern.');
//             return checkXPattern();
//         case 'anyLine': {
//             console.log('[checkPattern] Checking "anyLine" pattern.');
//             // Check all horizontal lines
//             for (let r = 0; r < 5; r++) {
//                 if (isLineMarked(markedGrid[r])) return true;
//             }
//             // Check all vertical lines
//             for (let c = 0; c < 5; c++) {
//                 const column = [];
//                 for (let r = 0; r < 5; r++) {
//                     column.push(markedGrid[r][c]);
//                 }
//                 if (isLineMarked(column)) return true;
//             }
//             // Check diagonal TL-BR
//             const diagTLBR = [];
//             for (let i = 0; i < 5; i++) { diagTLBR.push(markedGrid[i][i]); }
//             if (isLineMarked(diagTLBR)) return true;
            
//             // Check diagonal TR-BL
//             const diagTRBL = [];
//             for (let i = 0; i < 5; i++) { diagTRBL.push(markedGrid[i][4 - i]); }
//             if (isLineMarked(diagTRBL)) return true;
 
//             // If none of the above returned true, it's not a win
//             return false;
//         }    
//         case 'custom':
//             console.log('[checkPattern] Checking "custom" pattern.');
//             if (!customPatternGrid) {
//                 console.error("[checkPattern] Error: 'custom' pattern selected but no customPatternGrid provided.");
//                 return false;
//             }
//             console.log('[checkPattern] Custom pattern grid used for verification:', JSON.stringify(customPatternGrid, null, 2));
//             return checkCustomPattern();
//         default:
//             console.warn(`[checkPattern] Unknown winning pattern: ${patternName}. Returning false.`);
//             return false;
//     }
// };

const checkPattern = (markedGrid, patternName, customPatternGrid = null) => {
    console.log(`\n[checkPattern] Verifying pattern "${patternName}"`);
    const isLineMarked = (line) => line.every(cell => cell);

    // Helper functions that find and return the names of any winning lines
    const checkHorizontal = () => {
        const lines = [];
        for (let r = 0; r < 5; r++) { if (isLineMarked(markedGrid[r])) lines.push(`row_${r}`); }
        return lines;
    };
    const checkVertical = () => {
        const lines = [];
        for (let c = 0; c < 5; c++) { if (isLineMarked(markedGrid.map(row => row[c]))) lines.push(`col_${c}`); }
        return lines;
    };
    const checkDiagonals = () => {
        const lines = [];
        if (isLineMarked(markedGrid.map((row, i) => row[i]))) lines.push('diag_tlbr');
        if (isLineMarked(markedGrid.map((row, i) => row[4 - i]))) lines.push('diag_trbl');
        return lines;
    };

     const checkInnerFourCorners = () => {
        // Checks the four corners around the central free space
        return markedGrid[1][1] && markedGrid[1][3] && markedGrid[3][1] && markedGrid[3][3];
    };

    const checkPlusPattern = () => {
        // This now correctly checks for the small 5-spot plus (center is free)
        return markedGrid[1][2] && markedGrid[2][1] && markedGrid[2][3] && markedGrid[3][2];
    };
    
    let winningLines = [];

    switch (patternName) {
        case 'anyLine':
            winningLines = [...checkHorizontal(), ...checkVertical(), ...checkDiagonals()];
            break;

        case 'anyTwoLines':
            const allFoundLines = [...checkHorizontal(), ...checkVertical(), ...checkDiagonals()];
            if (allFoundLines.length >= 2) {
                winningLines = allFoundLines;
            }
            break;

        case 'horizontalLine':
            winningLines = checkHorizontal();
            break;

        case 'verticalLine':
            winningLines = checkVertical();
            break;

        case 'diagonalTLBR':
            if (isLineMarked(markedGrid.map((row, i) => row[i]))) winningLines.push('diag_tlbr');
            break;
            
        case 'diagonalTRBL':
            if (isLineMarked(markedGrid.map((row, i) => row[4 - i]))) winningLines.push('diag_trbl');
            break;

        case 'fourCorners':
            if (markedGrid[0][0] && markedGrid[0][4] && markedGrid[4][0] && markedGrid[4][4]) {
                winningLines = ['four_corners']; // Special case, no line to draw, but still a win
            }
            break;

        case 'xPattern':
            const diagonals = checkDiagonals();
            if (diagonals.length === 2) {
                winningLines = diagonals;
            }
            break;
       case 'anyLineAndFourCorners': {
  const horizontalLines = checkHorizontal();
  const verticalLines = checkVertical();
  const diagonalLines = checkDiagonals();
  const hasLine = (horizontalLines.length + verticalLines.length + diagonalLines.length) > 0;

  const hasFourCorners = markedGrid[0][0] && markedGrid[0][4] &&
                         markedGrid[4][0] && markedGrid[4][4];

  if (hasLine) {
    winningLines = [...horizontalLines, ...verticalLines, ...diagonalLines];
  } else if (hasFourCorners) {
    winningLines = ['four_corners'];
  }
  break;
        }
        case 'fullHouse':
            let isFullHouse = true;
            for (let r = 0; r < 5; r++) { if (!isLineMarked(markedGrid[r])) isFullHouse = false; }
            if (isFullHouse) {
                winningLines = ['full_house']; // Special case, no line to draw, but still a win
            }
            break;
        
         case 'specialCombo': {
            // 1. Get specific lines
            const horizontalLines = checkHorizontal();
            const verticalLines = checkVertical();
            const diagonalLines = checkDiagonals();
            const lines = [...horizontalLines, ...verticalLines, ...diagonalLines];

            // 2. Check specific shapes
            const hasFourCorners = markedGrid[0][0] && markedGrid[0][4] && markedGrid[4][0] && markedGrid[4][4];
            const hasInnerCorners = markedGrid[1][1] && markedGrid[1][3] && markedGrid[3][1] && markedGrid[3][3];
            const hasPlusPattern = markedGrid[1][2] && markedGrid[2][1] && markedGrid[2][3] && markedGrid[3][2];

            // 3. Return the SPECIFIC result (Just like anyLineAndFourCorners)
            winningLines = [...lines];
            if (hasFourCorners) winningLines.push('four_corners');
            if (hasInnerCorners) winningLines.push('inner_four_corners');
            if (hasPlusPattern) winningLines.push('plus_pattern');
            break;
        }

        case 'specialComboWithOutInerplus': {
            const lines = [...checkHorizontal(), ...checkVertical(), ...checkDiagonals()];
            const hasFourCorners = markedGrid[0][0] && markedGrid[0][4] && markedGrid[4][0] && markedGrid[4][4];
            const hasInnerCorners = checkInnerFourCorners();

            winningLines = [...lines];
            if (hasFourCorners) winningLines.push('four_corners');
            if (hasInnerCorners) winningLines.push('inner_four_corners');
            break;
        }

        case 'specialComboWithOutInercorner': {
            const lines = [...checkHorizontal(), ...checkVertical(), ...checkDiagonals()];
            const hasFourCorners = markedGrid[0][0] && markedGrid[0][4] && markedGrid[4][0] && markedGrid[4][4];
            const hasPlus = checkPlusPattern();

            winningLines = [...lines];
            if (hasFourCorners) winningLines.push('four_corners');
            if (hasPlus) winningLines.push('plus_pattern');
            break;
        }

        case 'specialComboWithOuterCorners': {
            const lines = [...checkHorizontal(), ...checkVertical(), ...checkDiagonals()];
            const hasFourCorners = markedGrid[0][0] && markedGrid[0][4] && markedGrid[4][0] && markedGrid[4][4];

            winningLines = [...lines];
            if (hasFourCorners) winningLines.push('four_corners');
            break;
        }
     
        
        case 'anyTwoLinesWithOuterCorners': {
            const lines = [...checkHorizontal(), ...checkVertical(), ...checkDiagonals()];
            const hasFourCorners = markedGrid[0][0] && markedGrid[0][4] && markedGrid[4][0] && markedGrid[4][4];

            const totalItems = lines.length + (hasFourCorners ? 1 : 0);
            if (totalItems >= 2) {
                winningLines = [...lines];
                if (hasFourCorners) winningLines.push('four_corners');
            }
            break;
        }

        case 'anyTwoLinesWithOuterInnerCorners': {
            const lines = [...checkHorizontal(), ...checkVertical(), ...checkDiagonals()];
            const hasFourCorners = markedGrid[0][0] && markedGrid[0][4] && markedGrid[4][0] && markedGrid[4][4];
            const hasInnerCorners = checkInnerFourCorners();

            const totalItems = lines.length + (hasFourCorners ? 1 : 0) + (hasInnerCorners ? 1 : 0);
            if (totalItems >= 2) {
                winningLines = [...lines];
                if (hasFourCorners) winningLines.push('four_corners');
                if (hasInnerCorners) winningLines.push('inner_four_corners');
            }
            break;
        }

        case 'anyTwoLinesWithOuterCornerAndPlus': {
            const lines = [...checkHorizontal(), ...checkVertical(), ...checkDiagonals()];
            const hasFourCorners = markedGrid[0][0] && markedGrid[0][4] && markedGrid[4][0] && markedGrid[4][4];
            const hasPlus = checkPlusPattern();

            const totalItems = lines.length + (hasFourCorners ? 1 : 0) + (hasPlus ? 1 : 0);
            if (totalItems >= 2) {
                winningLines = [...lines];
                if (hasFourCorners) winningLines.push('four_corners');
                if (hasPlus) winningLines.push('plus_pattern');
            }
            break;
        }

        case 'anyTwoLinesWithCornersAndPlus': {
            const lines = [...checkHorizontal(), ...checkVertical(), ...checkDiagonals()];
            const hasFourCorners = markedGrid[0][0] && markedGrid[0][4] && markedGrid[4][0] && markedGrid[4][4];
            const hasInnerCorners = checkInnerFourCorners();
            const hasPlus = checkPlusPattern();

            const totalItems = lines.length + (hasFourCorners ? 1 : 0) + (hasInnerCorners ? 1 : 0) + (hasPlus ? 1 : 0);
            if (totalItems >= 2) {
                winningLines = [...lines];
                if (hasFourCorners) winningLines.push('four_corners');
                if (hasInnerCorners) winningLines.push('inner_four_corners');
                if (hasPlus) winningLines.push('plus_pattern');
            }
            break;
        }


            case 'innerFourCorners':
            if (checkInnerFourCorners()) {
                winningLines = ['inner_four_corners']; // A special name for this win type
            }
            break;

        case 'plusPattern':
            if (checkPlusPattern()) {
                winningLines = ['plus_pattern']; // Use a single, clear name
            }
            break;

    

        case 'custom':
            if (!customPatternGrid) { return false; }
            let isCustomWin = true;
            for (let r = 0; r < 5; r++) {
                for (let c = 0; c < 5; c++) {
                    if (customPatternGrid[r][c] && !markedGrid[r][c]) {
                        isCustomWin = false;
                        break;
                    }
                }
                if (!isCustomWin) break;
            }
            if (isCustomWin) {
                winningLines = ['custom_win']; // Special case, no line to draw, but still a win
            }
            break;

        default:
            console.warn(`[checkPattern] Unknown winning pattern: ${patternName}. Returning false.`);
            return false;
    }

    // If the winningLines array has anything in it, return the array. Otherwise, return false.
    return winningLines.length > 0 ? winningLines : false;
};


// --- CORRECTED HELPER: calculateBalanceUpToDate ---
async function calculateBalanceUpToDate(userId, upToDate) {
    if (process.env.IS_ELECTRON_APP) {
        // --- OFFLINE (NeDB) LOGIC ---
        const userTransactions = await Transaction.find({ userId: userId, timestamp: { $lt: upToDate } });
        let balance = 0;
        userTransactions.forEach(t => {
            if (['deposit', 'win', 'cancellation'].includes(t.type)) {
                balance += t.amount;
            } else if (['bet', 'withdrawal', 'deactivation_charge'].includes(t.type)) {
                balance -= t.amount;
            }
        });
        return balance;
    } else {
        // --- ONLINE (MongoDB) LOGIC ---
        const objectUserId = new Types.ObjectId(userId);
        const result = await Transaction.aggregate([
            { $match: { userId: objectUserId, timestamp: { $lt: upToDate } } },
            { $group: {
                _id: null,
                totalPositive: { $sum: { $cond: [{ $in: ['$type', ['deposit', 'win', 'cancellation']] }, '$amount', 0] } },
                totalNegative: { $sum: { $cond: [{ $in: ['$type', ['bet', 'withdrawal', 'deactivation_charge']] }, '$amount', 0] } }
            } }
        ]);
        return (result[0]?.totalPositive || 0) - (result[0]?.totalNegative || 0);
    }
}



app.get('/api/admin/users/:userId/balance', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { userId } = req.params;
        let user;

        if (process.env.IS_ELECTRON_APP) {
            user = await User.findOne({ _id: userId }, { password: 0 });
        } else {
            user = await User.findById(userId).select('-password');
        }

        if (!user || user.role !== 'retail') {
            return res.status(404).json({ message: 'Retail user not found.' });
        }

        const currentBalance = await getCurrentUserBalance(userId);

        res.status(200).json({
            _id: user._id,
            username: user.username,
            isActive: user.isActive,
            balance: currentBalance,
        });
    } catch (error) {
        console.error('Admin get user balance error:', error);
        res.status(500).json({ message: 'Server error fetching user balance.' });
    }
});


// NEW HELPER FUNCTION: Check balance and update user status
// MODIFIED: checkBalanceAndSetStatus to use the new getCurrentUserBalance helper
// --- CORRECTED HELPER 2: checkBalanceAndSetStatus ---
async function checkBalanceAndSetStatus(userId) {
    try {
        const currentBalance = await getCurrentUserBalance(userId);
        const newIsActiveStatus = currentBalance > 0;

        if (process.env.IS_ELECTRON_APP) {
            // --- OFFLINE (NeDB) LOGIC ---
            const user = await User.findOne({ _id: userId });
            if (!user || user.role !== 'retail') return;
            if (user.isActive !== newIsActiveStatus) {
                await User.update({ _id: userId }, { $set: { isActive: newIsActiveStatus } });
                console.log(`User ${user.username} status updated to ${newIsActiveStatus ? 'active' : 'inactive'}.`);
            }
        } else {
            // --- ONLINE (MongoDB) LOGIC ---
            const user = await User.findById(userId);
            if (!user || user.role !== 'retail') return;
            if (user.isActive !== newIsActiveStatus) {
                user.isActive = newIsActiveStatus;
                await user.save();
                console.log(`User ${user.username} status updated to ${newIsActiveStatus ? 'active' : 'inactive'}.`);
            }
        }
    } catch (error) {
        console.error(`Error checking balance and status for user ${userId}:`, error);
    }
}

/**
 * MOCK HELPER FUNCTION: This function is a placeholder for actual Bingo winning pattern verification.
 * In a real application, this would involve parsing the player's bingoCard string into a 5x5 grid,
 * marking numbers from drawnNumbers on that grid, and then checking if the specified winningPatternName
 * (and customPatternGrid if 'custom') is achieved.
 *
 * For demonstration purposes, it currently implements a very simplistic win condition.
 * As requested, it ignores the winning pattern for now and only checks if all numbers are drawn.
 *
 * @param {string} playerBingoCardString - The player's bingo card (e.g., "B1-2-3-4-5-I16...")
 * @param {Array<number>} drawnNumbers - An array of numbers already drawn in the game.
 * @param {string} winningPatternName - The name of the winning pattern (e.g., 'fullHouse', 'horizontalLine', 'custom').
 * @returns {boolean} - True if the winning pattern is achieved, false otherwise.
 */


// --- Initial Data Setup ---
// --- CORRECTED FUNCTION: setupInitialData ---
async function setupInitialData() {
  try {
    const adminUser = await User.findOne({ username: 'admin' });
    if (!adminUser) {
      console.log('No admin user found, creating default admin...');
      const hashedPassword = await bcrypt.hash('adminpassword', 10);
      const newAdmin = await User.insert({
          username: 'admin',
          password: hashedPassword,
          role: 'admin',
          isActive: true
      });
      console.log('Default admin user created.');

      // The returned document might be an array or object
      const createdAdmin = Array.isArray(newAdmin) ? newAdmin[0] : newAdmin;

      await Transaction.insert({
          userId: createdAdmin._id,
          username: 'admin',
          type: 'deposit',
          amount: 10000,
          timestamp: new Date()
      });
      console.log('Initial deposit for admin created.');
    }

    const defaultCashier = await CashierConfig.findOne({ game_type: 'BINGO' });
    if (!defaultCashier) {
      await CashierConfig.insert({
          game_type: 'BINGO',
          betAmount: 10,
          houseEdge: 15,
          winningPattern: 'anyLine',
      });
      console.log('Default BINGO cashier config created.');
    }
  } catch (error) {
    console.error('Error during initial data setup:', error);
  }
}

if (!process.env.IS_ELECTRON_APP) {
  setupInitialData();
}

// --- Authentication Middleware ---


// +++ ADD THIS BLOCK BEFORE app.post('/api/login'...) +++

// Helper: Find USB Drive
const findUsbBackupPath = () => {
    try {
        // Ask Windows for Removable (2) or Local Disks (3)
        const stdout = execSync('wmic logicaldisk where "drivetype=2 or drivetype=3" get deviceid').toString();
        const driveLetters = stdout.match(/[A-Z]:/g) || [];

        for (const drive of driveLetters) {
            if (drive.toUpperCase() === 'C:') continue; // Skip System Drive
            const checkPath = path.join(`${drive}\\`, 'BINGO_BACKUP');
            if (fs.existsSync(checkPath)) return checkPath;
        }
    } catch (error) {
        // Fallback scan
        const letters = 'DEFGHIJKLMNOPQRSTUVWXYZ'.split('');
        for (const letter of letters) {
            const checkPath = path.join(`${letter}:\\`, 'BINGO_BACKUP');
            try { if (fs.existsSync(checkPath)) return checkPath; } catch (e) {}
        }
    }
    return null;
};

// Endpoint: Backup System
// app.post('/api/system/backup', authenticateToken, (req, res) => {
//     // Use the Global Path variable
//     if (!globalUserDataPath) return res.status(500).json({ message: "Server path not initialized." });

//     const usbPath = findUsbBackupPath();
//     if (!usbPath) return res.status(404).json({ message: "No USB found. Create 'BINGO_BACKUP' folder on USB." });

//     const files = ['users.db', 'transactions.db', 'config.db', 'usedVouchers.db'];
//     let successCount = 0;
//     let errors = [];

//     files.forEach(file => {
//         const source = path.join(globalUserDataPath, file);
//         const dest = path.join(usbPath, file);
        
//         if (fs.existsSync(source)) {
//             try {
//                 const data = fs.readFileSync(source); // Read
//                 fs.writeFileSync(dest, data);         // Write
//                 successCount++;
//             } catch (err) {
//                 errors.push(`${file}: ${err.message}`);
//             }
//         }
//     });

//     if (errors.length > 0) return res.status(500).json({ message: `Partial Error: ${errors.join(', ')}` });
//     res.status(200).json({ message: `Success! Saved ${successCount} files.` });
// });


// POST: Create a Secure Backup on USB
app.post('/api/system/backup', authenticateToken, async (req, res) => {
    if (!globalUserDataPath) return res.status(500).json({ message: "Server path not initialized." });

    try {
        // 1. Calculate the REAL Money MANUALLY (Fixing the math here locally)
        // We do not use the global function so we don't break other things.
        let correctBalance = 0;
        
        // Fetch all transactions for this user
        const allTxs = await Transaction.find({ userId: req.user.userId });
        
        allTxs.forEach(t => {
            // ADD MONEY
            if (['deposit', 'win', 'cancellation'].includes(t.type)) {
                correctBalance += t.amount;
            } 
            // SUBTRACT MONEY (This ensures bets/withdrawals are counted)
            else if (['bet', 'withdrawal', 'deactivation_charge', 'commission_charge'].includes(t.type)) {
                correctBalance -= t.amount;
            }
        });

        const machineId = machineIdSync({original: true});
        const now = new Date();
        
        // 2. Bundle the data into a secure package
        const verificationData = {
            date: now.toISOString(),
            money: correctBalance, // <--- Now holds the correctly calculated amount
            pc: machineId,
            user: req.user.username
        };

        // 3. Encrypt it (User cannot read or edit this)
        const encryptedReceipt = encrypt(JSON.stringify(verificationData));

        // Wait a moment to ensure UI is in sync
        await new Promise(resolve => setTimeout(resolve, 2000));

        // 4. Find USB and Create Unique Folder
        let targetUsbPath = null;
        const timeStampName = now.toISOString().replace(/T/, '_').replace(/:/g, '-').split('.')[0];
        const uniqueFolderName = `BINGO_BACKUP_${timeStampName}`;

        // Windows command to find USB drives
        try {
            const stdout = execSync('wmic logicaldisk where "drivetype=2 or drivetype=3" get deviceid').toString();
            const driveLetters = stdout.match(/[A-Z]:/g) || [];

            for (const drive of driveLetters) {
                if (drive.toUpperCase() === 'C:') continue; // Skip System Drive
                const potentialPath = path.join(`${drive}\\`, uniqueFolderName);
                try {
                    fs.mkdirSync(potentialPath); 
                    targetUsbPath = potentialPath;
                    break; 
                } catch (e) { continue; }
            }
        } catch (e) { console.error("USB Scan Error:", e); }

        if (!targetUsbPath) return res.status(404).json({ message: "No writable USB drive found. Please insert USB." });

        // 5. SAVE THE SECRET FILE (The one they send to you)
        try {
            fs.writeFileSync(path.join(targetUsbPath, 'SEND_TO_ADMIN.txt'), encryptedReceipt);
        } catch (e) { console.error("Could not write receipt"); }

        res.status(200).json({ message: `Backup Successful! Folder: ${uniqueFolderName}` });

    } catch (error) {
        console.error("Backup Error:", error);
        res.status(500).json({ message: "Backup failed due to server error." });
    }
});

// POST: Admin Verify Backup & Generate Code
app.post('/api/admin/check-receipt', authenticateToken, isAdmin, (req, res) => {
    const { fileContent } = req.body; // Paste the text from SEND_TO_ADMIN.txt here

    if (!fileContent) return res.status(400).json({ valid: false, message: "No content provided." });

    try {
        // 1. Decrypt the file
        const decryptedString = decrypt(fileContent.trim());
        const data = JSON.parse(decryptedString);

        // 2. Generate a RESTORE CODE based on this specific backup
        // This code serves as a password. They can't restore without it.
        // We take the last 6 digits of a hash of (ComputerID + Date + SecretKey)
        const secureCode = crypto.createHmac('sha256', SECRET_KEY)
                                 .update(data.pc + data.date) 
                                 .digest('hex')
                                 .substring(0, 6)
                                 .toUpperCase();

        // 3. Send the truth back to the Admin Dashboard
        res.json({
            valid: true,
            info: {
                Backup_Time: new Date(data.date).toLocaleString(),
                REAL_BALANCE: data.money.toFixed(2), // <--- CHECK THIS NUMBER CAREFULLY
                Computer_ID: data.pc,
                User: data.user
            },
            GENERATED_CODE: secureCode // <--- Give this to the user ONLY if balance looks correct
        });

    } catch (e) {
        console.error("Verification error:", e);
        res.json({ valid: false, message: "INVALID or FAKE FILE. Do not restore." });
    }
});

// POST: User Restore System (Requires Admin Code)
app.post('/api/system/restore', authenticateToken, async (req, res) => {
    // usbFolderPath: e.g. "E:\BINGO_BACKUP_2023..."
    // adminCode: The 6-digit code you gave them
    const { usbFolderPath, adminCode } = req.body; 

    if (!usbFolderPath || !adminCode) return res.status(400).json({ message: "Missing folder path or code." });

    try {
        // 1. Find the secret file in that folder
        const secretFilePath = path.join(usbFolderPath, 'SEND_TO_ADMIN.txt');
        if (!fs.existsSync(secretFilePath)) {
            return res.status(400).json({ message: "Security file (SEND_TO_ADMIN.txt) is missing from this backup." });
        }

        // 2. Read and Decrypt it to verify the code
        const fileContent = fs.readFileSync(secretFilePath, 'utf8');
        const data = JSON.parse(decrypt(fileContent.trim()));

        // 3. Re-calculate the code to see if it matches what they typed
        const validCode = crypto.createHmac('sha256', SECRET_KEY)
                                .update(data.pc + data.date)
                                .digest('hex')
                                .substring(0, 6)
                                .toUpperCase();

        if (adminCode.trim().toUpperCase() !== validCode) {
            return res.status(403).json({ message: "INCORRECT CODE. Restore denied." });
        }

        // 4. Code is Valid! Restore the database files.
        const files = ['users.db', 'transactions.db', 'config.db', 'usedVouchers.db', 'commissionTiers.db'];
        let restoredCount = 0;

        files.forEach(file => {
            const source = path.join(usbFolderPath, file);
            const dest = path.join(globalUserDataPath, file);
            if (fs.existsSync(source)) {
                try { 
                    fs.copyFileSync(source, dest); 
                    restoredCount++;
                } catch (e) { console.error(`Failed to copy ${file}`, e); }
            }
        });

        // 5. Success
        res.status(200).json({ 
            success: true, 
            message: `System Restored Successfully (${restoredCount} files). Please RESTART the application now.` 
        });

    } catch (error) {
        console.error("Restore Error:", error);
        res.status(500).json({ message: "Critical error during restore." });
    }
});


// ==========================================
// REDEEM RESTORE CREDIT (With Debug Logs)
// ==========================================
app.post('/api/offline/redeem-restore-credit', authenticateToken, async (req, res) => {
    const { moneyCode } = req.body; 
    const { userId, username } = req.user;

    console.log("\n--- RESTORE ATTEMPT ---");
    console.log("User:", username);
    console.log("Input Code Length:", moneyCode ? moneyCode.length : "N/A");

    if (!moneyCode) return res.status(400).json({ message: "Code is required." });

    try {
        // 1. Attempt Decryption
        const decryptedString = decrypt(moneyCode.trim());
        
        // DEBUG: Check if decryption worked
        if (!decryptedString || decryptedString === moneyCode.trim()) {
            console.log("❌ Decryption Failed. Result was null or same as input.");
            console.log("   Possible Cause: SECRET_KEY mismatch between Admin Tool and Server.");
            return res.status(400).json({ message: "Invalid Code (Decryption Failed)." });
        }

        console.log("✅ Decryption Successful!");
        
        let payload;
        try {
            payload = JSON.parse(decryptedString);
        } catch (jsonErr) {
            console.log("❌ JSON Parse Failed. Decrypted content isn't valid JSON.");
            return res.status(400).json({ message: "Corrupt Code Data." });
        }

        console.log("Payload Type:", payload.type);
        console.log("Target Machine:", payload.target_machine);

        // 2. Verify Type
        if (payload.type !== 'EMERGENCY_RESTORE') {
            console.log("❌ Wrong Type. Expected EMERGENCY_RESTORE.");
            return res.status(400).json({ message: "This is not a restore code." });
        }

        // 3. Verify Machine Lock
        const currentMachineId = machineIdSync({original: true});
        console.log("Server Machine ID:", currentMachineId);

        if (payload.target_machine !== currentMachineId) {
            console.log("❌ Machine ID Mismatch!");
            console.log(`   Code is for: ${payload.target_machine}`);
            console.log(`   This PC is:  ${currentMachineId}`);
            return res.status(403).json({ message: `Security Alert: Code is for PC ${payload.target_machine}, but this is ${currentMachineId}` });
        }

        // 4. Verify Double Spend
        const alreadyUsed = await UsedVoucher.findOne({ code: payload.voucher_id });
        if (alreadyUsed) {
            console.log("❌ Code already used.");
            return res.status(403).json({ message: "This code has already been used." });
        }

        // 5. Success
        await Transaction.insert({
            userId,
            username,
            type: 'deposit',
            amount: payload.amount,
            timestamp: new Date(),
            notes: `System Restore: ${payload.voucher_id}`
        });

        await UsedVoucher.insert({
            code: payload.voucher_id,
            redeemedBy: userId,
            redeemedAt: new Date()
        });

        await checkBalanceAndSetStatus(userId);
        const newBalance = await getCurrentUserBalance(userId);

        console.log(`✅ Success! Added ${payload.amount}. New Balance: ${newBalance}`);

        res.status(200).json({ 
            success: true, 
            message: `Success! Restored ${payload.amount} ETB. New Balance: ${newBalance.toFixed(2)}` 
        });

    } catch (e) {
        console.error("CRITICAL ERROR:", e);
        res.status(400).json({ message: "Invalid Code." });
    }
});


const generateActivationKey = (machineId) => {
    // Simple math to make a key. You can make this more complex.
    // Example: HMAC SHA256 of MachineID + Your Secret
    return crypto.createHmac('sha256', SECRET_KEY).update(machineId).digest('hex').substring(0, 8).toUpperCase();
};

// 2. GET: Check License Status
app.get('/api/system/license', async (req, res) => {
    const machineId = machineIdSync({original: true});
    const config = await CashierConfig.findOne({ game_type: 'BINGO' }); // Storing license in Config for simplicity
    
    const expectedKey = generateActivationKey(machineId);
    // In your DB, you might save the licenseKey in a new field. 
    // For now, let's assume if it's not in the DB, it's locked.
    
    // We will store the license key in the 'winningPattern' field of a DUMMY config entry or a new field
    // But to keep it simple for you, let's look for a specific license document.
    const licenseDoc = await CommissionTier.findOne({ label: 'SYSTEM_LICENSE' }); 

    if (licenseDoc && licenseDoc.percentage === 1) { // We use 'percentage: 1' as "Activated"
         res.json({ locked: false, machineId });
    } else {
         res.json({ locked: true, machineId });
    }
});

// 3. POST: Activate System
app.post('/api/system/activate', async (req, res) => {
    const { key } = req.body;
    const machineId = machineIdSync({original: true});
    const expectedKey = generateActivationKey(machineId);

    console.log("------------------------------------------------");
    console.log("ACTIVATION ATTEMPT:");
    console.log("User Typed: ", key);
    console.log("CORRECT KEY IS: ", expectedKey); // <--- COPY THIS FROM TERMINAL
    console.log("------------------------------------------------");

    if (key === expectedKey) {
        // Save "Activated" status to DB
        // We reuse CommissionTier as a storage for license to avoid making new Schemas if you are tired
        // await CommissionTier.update(
        //     { label: 'SYSTEM_LICENSE' },
        //     { $set: { label: 'SYSTEM_LICENSE', percentage: 1, min: 0, max: 0, userId: new Types.ObjectId() } }, // Mock ID
        //     { upsert: true }
        // );
        await CommissionTier.update(
            { label: 'SYSTEM_LICENSE' },
            { $set: { label: 'SYSTEM_LICENSE', percentage: 1, min: expectedKey, max: 0, userId: 'LICENSE' } }, 
            { upsert: true }
        );
        res.json({ success: true, message: "System Activated Successfully!" });
    } else {
        res.status(403).json({ success: false, message: "Invalid Key." });
    }
});


// --- REPLACE YOUR LOGIN ROUTE WITH THIS ---
app.post('/api/login', async (req, res) => {
  try {

    if (process.env.IS_ELECTRON_APP) {
        const licenseDoc = await CommissionTier.findOne({ label: 'SYSTEM_LICENSE' });
        
        const currentMachineId = machineIdSync({original: true});
       const expectedKey = crypto.createHmac('sha256', SECRET_KEY).update(currentMachineId).digest('hex').substring(0, 8).toUpperCase();

        // if (!licenseDoc || licenseDoc.percentage !== 1) {
        //      const machineId = machineIdSync({original: true});
        //      return res.status(402).json({ 
        //          message: 'System Locked. Contact Admin.', 
        //          errorType: 'LICENSE_REQUIRED',
        //          machineId: machineId 
        //      });
        // }
        if (!licenseDoc || licenseDoc.percentage !== 1 || licenseDoc.min !== expectedKey) {
             return res.status(402).json({ 
                 message: `System Locked. ID: ${currentMachineId}. Call Admin.`, 
                 errorType: 'LICENSE_REQUIRED',
                 machineId: currentMachineId 
             });
        }
    }

    const { username, password } = req.body;
    let user;
    
    // 1. Try Local User
    if (process.env.IS_ELECTRON_APP) {
        user = await User.findOne({ username });
    } else {
        user = await User.findOne({ username });
    }

    // +++ START NEW RECOVERY LOGIC +++
    // 2. If user missing locally AND we are offline, Check USB
    // if (process.env.IS_ELECTRON_APP && globalUserDataPath) {
    //     console.log("DEBUG: Attempting USB recovery...");
    //      const usbPath = findUsbBackupPath();
    //      console.log("DEBUG: USB Path found:", usbPath);
    //      if (usbPath) {
    //          console.log(`[Smart Login] User missing. Checking USB at ${usbPath}...`);
    //          // Open USB Database using global decrypt function
    //          const UsbUserDB = Datastore.create({ 
    //              filename: path.join(usbPath, 'users.db'), 
    //              autoload: true,
    //              afterSerialization: (doc) => encrypt(doc),
    //              beforeDeserialization: (line) => decrypt(line)
    //          });

    //           const UsbTransDB = Datastore.create({ 
    //              filename: path.join(usbPath, 'transactions.db'), 
    //              autoload: true, 
    //              beforeDeserialization: (line) => decrypt(line) 
    //          });
             
    //          const usbUser = await UsbUserDB.findOne({ username });

    //          // If credentials match USB, Restore Data
    //          if (usbUser && await bcrypt.compare(password, usbUser.password)) {

    //             const localTxCount = user ? await Transaction.count({ userId: user._id }) : 0;
    //              const usbTxCount = await UsbTransDB.count({ userId: usbUser._id });
                 
    //              console.log(`[COMPARE] Local Txs: ${localTxCount} | USB Txs: ${usbTxCount}`);

    //              if (!user || (usbTxCount > localTxCount)) {
    //              console.log('[Smart Login] Match found on USB. Restoring data...');
    //              const files = ['users.db', 'transactions.db', 'config.db', 'usedVouchers.db'];
                 
    //              files.forEach(file => {
    //                  const source = path.join(usbPath, file);
    //                  const dest = path.join(globalUserDataPath, file);
    //                  if (fs.existsSync(source)) {
    //                      try {
    //                          const data = fs.readFileSync(source);
    //                          fs.writeFileSync(dest, data);
    //                      } catch(e) { console.error("Copy failed", e); }
    //                  }
    //              });

    //              // RELOAD DATABASES IN MEMORY
    //              // We manually recreate them using the global path and global encryption functions
    //              const createDB = (name) => Datastore.create({
    //                 filename: path.join(globalUserDataPath, name),
    //                 autoload: true,
    //                 afterSerialization: (doc) => encrypt(doc),
    //                 beforeDeserialization: (line) => decrypt(line)
    //              });

    //              User = createDB('users.db');
    //              Transaction = createDB('transactions.db');
    //              CashierConfig = createDB('config.db');
    //              CommissionTier = createDB('commissionTiers.db');
    //              UsedVoucher = createDB('usedVouchers.db');

    //              // Get user again from the newly restored DB
    //              user = await User.findOne({ username });
    //              } else {
    //                  console.log("[Smart Login] Local data is newer or equal to USB. Keeping Local.");
    //              }
    //          }
    //      }
    // }
    // +++ END NEW RECOVERY LOGIC +++

    if (!user) {
      return res.status(400).json({ message: 'Invalid username or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid username or password.' });
    }

    // Check if user is active
    // if (user.isActive === false) { 
    //     return res.status(403).json({ message: 'Your account is currently inactive. Please contact support.' });
    // }

    const token = jwt.sign(
      { userId: user._id, username: user.username, role: user.role }, // Include role in token
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(200).json({ message: 'Login successful!', token, user: { id: user._id, username: user.username, role: user.role } });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error during login.' });
  }
});


// --- ADMIN MANAGEMENT ENDPOINTS (NEW SECTION) ---
// These endpoints are protected by `authenticateToken` and `isAdmin` middleware.

// Register New Retail User
// --- CORRECTED register-retail-user ENDPOINT ---
app.post('/api/admin/register-retail-user', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { username, password, initialBalance } = req.body;

        if (!username || !password || typeof initialBalance !== 'number' || initialBalance < 0) {
            return res.status(400).json({ message: 'Missing or invalid user data.' });
        }

        const existingUser = await User.findOne({ username });
        if (existingUser) {
            return res.status(400).json({ message: 'Username already exists.' });
        }

        // 1. Manually hash the password. This is now required for both online and offline modes.
        const hashedPassword = await bcrypt.hash(password, 10);

        // 2. Use the '.insert()' method, which works for BOTH Mongoose and NeDB.
        // We capture the returned document to get its _id for the transaction.
        const newUserDoc = await User.insert({
            username,
            password: hashedPassword,
            role: 'retail',
            isActive: initialBalance > 0, // User is active only if they have a balance
            useTieredCommission: true
        });
        
        // newUserDoc might be an array or an object depending on the library.
        const createdUser = Array.isArray(newUserDoc) ? newUserDoc[0] : newUserDoc;

        // 3. If there's an initial balance, create the transaction using '.insert()'.
        if (initialBalance > 0) {
            await Transaction.insert({
                userId: createdUser._id, // Use the ID from the document we just created
                username: createdUser.username,
                type: 'deposit',
                amount: initialBalance,
                timestamp: new Date()
            });
        }

        res.status(201).json({ message: 'Retail user registered successfully!' });

    } catch (error) {
        console.error('Admin register retail user error:', error);
        res.status(500).json({ message: 'Server error during retail user registration.' });
    }
});

// Get All Retail Users (for Admin Dashboard list)
// --- CORRECTED ENDPOINT: Get All Retail Users ---
app.get('/api/admin/retail-users', authenticateToken, isAdmin, async (req, res) => {
    try {
        let retailUsers;
        if (process.env.IS_ELECTRON_APP) {
            // NeDB uses a projection object: { field: 0 } means exclude.
            retailUsers = await User.find({ role: 'retail' }, { password: 0 });
        } else {
            // Mongoose uses .select()
            retailUsers = await User.find({ role: 'retail' }).select('-password');
        }
        res.status(200).json(retailUsers);
    } catch (error) {
        console.error('Admin get retail users error:', error);
        res.status(500).json({ message: 'Server error fetching retail users.' });
    }
});

// Get Retail User Balance and Info
// MODIFIED: Get Retail User Balance and Info endpoint
// --- CORRECTED ENDPOINT: Get User Balance ---
app.get('/api/admin/users/:userId/balance', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { userId } = req.params;
        let user;

        if (process.env.IS_ELECTRON_APP) {
            user = await User.findOne({ _id: userId }, { password: 0 });
        } else {
            user = await User.findById(userId).select('-password');
        }

        if (!user || user.role !== 'retail') {
            return res.status(404).json({ message: 'Retail user not found.' });
        }

        const currentBalance = await getCurrentUserBalance(userId);

        res.status(200).json({
            _id: user._id,
            username: user.username,
            isActive: user.isActive,
            balance: currentBalance,
        });
    } catch (error) {
        console.error('Admin get user balance error:', error);
        res.status(500).json({ message: 'Server error fetching user balance.' });
    }
});

// Recharge Retail User Balance
// --- CORRECTED ENDPOINT: Recharge User ---
app.post('/api/admin/users/:userId/recharge', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { userId } = req.params;
        const { amount } = req.body;
        if (typeof amount !== 'number' || amount <= 0) {
            return res.status(400).json({ message: 'Recharge amount must be a positive number.' });
        }

        const user = await (process.env.IS_ELECTRON_APP ? User.findOne({ _id: userId }) : User.findById(userId));
        if (!user || user.role !== 'retail') {
            return res.status(404).json({ message: 'Retail user not found.' });
        }

        await Transaction.insert({
            userId: user._id,
            username: user.username,
            type: 'deposit',
            amount: amount,
            timestamp: new Date()
        });

        await checkBalanceAndSetStatus(user._id);
        res.status(200).json({ message: `Successfully recharged ${user.username} with ${amount} ETB.` });
    } catch (error) {
        console.error('Admin recharge user error:', error);
        res.status(500).json({ message: 'Server error during user recharge.' });
    }
});

// Update Retail User Status (Activate/Deactivate)
// MODIFIED: Update Retail User Status (Activate/Deactivate) endpoint
// --- CORRECTED ENDPOINT: Update User Status ---
app.patch('/api/admin/users/:userId/status', authenticateToken, isAdmin, async (req, res) => {
    try {
        const { userId } = req.params;
        const { isActive } = req.body;
        if (typeof isActive !== 'boolean') {
            return res.status(400).json({ message: 'Invalid status provided.' });
        }

        let message;
        if (process.env.IS_ELECTRON_APP) {
            // --- OFFLINE (NeDB) ---
            const user = await User.findOne({ _id: userId });
            if (!user || user.role !== 'retail') return res.status(404).json({ message: 'Retail user not found.' });
            
            await User.update({ _id: userId }, { $set: { isActive: isActive } });
            message = `User ${user.username} account is now ${isActive ? 'active' : 'inactive'}.`;

            if (!isActive) {
                const currentBalance = await getCurrentUserBalance(userId);
                if (currentBalance > 0) {
                    await Transaction.insert({ userId, username: user.username, type: 'deactivation_charge', amount: currentBalance, timestamp: new Date() });
                    message += ` Remaining balance of ${currentBalance.toFixed(2)} ETB has been charged.`;
                }
            }
        } else {
            // --- ONLINE (MongoDB) ---
            const user = await User.findById(userId);
            if (!user || user.role !== 'retail') return res.status(404).json({ message: 'Retail user not found.' });
            
            user.isActive = isActive;
            await user.save();
            message = `User ${user.username} account is now ${isActive ? 'active' : 'inactive'}.`;

            if (!isActive) {
                const currentBalance = await getCurrentUserBalance(userId);
                if (currentBalance > 0) {
                    const chargeTransaction = new Transaction({ userId, username: user.username, type: 'deactivation_charge', amount: currentBalance });
                    await chargeTransaction.save();
                    message += ` Remaining balance of ${currentBalance.toFixed(2)} ETB has been charged.`;
                }
            }
        }
        res.status(200).json({ message, isActive });
    } catch (error) {
        console.error('Admin update user status error:', error);
        res.status(500).json({ message: 'Server error updating user status.' });
    }
});

// --- GAME-SPECIFIC ENDPOINTS (Aligned with your provided list) ---

// OAe: GET /api/bingo-card/default
app.get('/api/bingo-card/default', authenticateToken, async (req, res) => {
    const defaultCardData = generateBingoCard("dummy");
    res.status(200).json({ card: defaultCardData, message: "Default bingo card generated." });
});


 function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
  }


// BAe: POST /api/bingo-game/generate
app.post('/api/bingo-game/generate', authenticateToken, async (req, res) => {
  try {
    // ADD customPatternDefinition to destructuring
    const { betAmount, houseEdge, winningPattern,customPatternDefinition } = req.body;
    const user = req.user;

    if (!betAmount || !houseEdge || !winningPattern) {
      return res.status(400).json({ message: 'Missing game parameters.' });
    }

    // Validate custom pattern if selected
    if (winningPattern === 'custom' && (!customPatternDefinition || !Array.isArray(customPatternDefinition) || customPatternDefinition.length !== 5)) {
        return res.status(400).json({ message: 'Invalid custom pattern definition provided.' });
    }

    const gameId = `GAME_${Date.now()}_${Math.random().toString(36).substr(2, 5).toUpperCase()}`;
    // activeGames.clear();

    const initialNumbers = Array.from({ length: 75 }, (_, i) => i + 1);
    shuffleArray(initialNumbers);

    const newGameState = {
      gameId,
      status: 'waiting_for_players',
      betAmount: Number(betAmount),
      houseEdge: Number(houseEdge),
      winningPattern,
      players: [],
      drawnNumbers: [],
      lastCalledNumber: null,
    //   uncalledNumbers: Array.from({ length: 75 }, (_, i) => i + 1).sort(() => Math.random() - 0.5),
   uncalledNumbers: initialNumbers,
      startTime: new Date(),
      // CONDITIONAL: Store customPatternGrid if the pattern is 'custom'
      customPatternGrid: winningPattern === 'custom' ? customPatternDefinition : null,
      useTieredCommission: true,
    };

    
    activeGames.set(gameId, newGameState);
    console.log(`Game ${gameId} generated/started by ${user.username} (in-memory).`);
    res.status(200).json({
      message: 'Game generated successfully!', gameId: newGameState.gameId,
      gameState: { status: newGameState.status, players: newGameState.players,
          drawnNumbers: newGameState.drawnNumbers, lastCalledNumber: newGameState.lastCalledNumber,
          uncalledNumbers: newGameState.uncalledNumbers.length,
      }
    });
  } catch (error) {
    console.error('Error generating game:', error);
    res.status(500).json({ message: 'Server error during game generation.' });
  }
});


// RAe: POST /api/bingo-card/activate-tickets

// MODIFIED: Activate Tickets endpoint with balance and active status checks
// MODIFIED: Activate Tickets endpoint with balance and active status checks
// --- REPLACE your activate-tickets endpoint with this ---
// --- CORRECTED ENDPOINT: Activate Tickets ---
app.post('/api/bingo-card/activate-tickets/:gameId', authenticateToken, async (req, res) => {
    // ... (Your existing logic is fine, but the User.findById call needs to be fixed)
    const { gameId } = req.params;
    const gameState = activeGames.get(gameId);
    if (!gameState) return res.status(404).json({ message: 'Game not found.' });
    const { ticketIds } = req.body;
    if (!ticketIds || !Array.isArray(ticketIds) || ticketIds.length === 0) return res.status(400).json({ message: 'Invalid ticketIds.' });
    if (gameState.status !== 'waiting_for_players') return res.status(400).json({ message: 'Cannot activate tickets now.' });
    
    // THE FIX IS HERE
    const user = await (process.env.IS_ELECTRON_APP ? User.findOne({ _id: req.user.userId }) : User.findById(req.user.userId));
    // ... (The rest of your function is correct)

    if (!user) return res.status(404).json({ message: 'User not found.' });
    if (!user.isActive) return res.status(403).json({ message: 'Your account is inactive.' });

    const totalBetCost = gameState.betAmount * ticketIds.length;
    const currentBalance = await getCurrentUserBalance(user._id);
    if (currentBalance < totalBetCost) {
        return res.status(403).json({ message: `Insufficient balance.` });
    }

    // ... (The rest of your function is correct)
    const playersAdded = [];
    for (const slipId of ticketIds) {
        const stringSlipId = String(slipId);
        if (gameState.players.some(p => p.slipId === stringSlipId)) continue;
        const card = generateBingoCard(stringSlipId);
        if (card === null) return res.status(400).json({ message: `Card data not found for slip ID ${stringSlipId}.` });
        playersAdded.push({ id: `P${stringSlipId}`, slipId: stringSlipId, bingoCard: card, status: 'Active' });
    }
    gameState.players.push(...playersAdded);
    activeGames.set(gameId, gameState);
    try {
         const betTransactions = playersAdded.map(p => ({
             userId: req.user.userId,
             username: req.user.username,
             gameId: gameState.gameId,
             slipId: p.slipId,
             type: 'bet',
             amount: gameState.betAmount,
             gameType: gameState.winningPattern,
             cardPrice: gameState.betAmount,
             noOfCards: 1,
             timestamp: new Date()
         }));
         if (betTransactions.length > 0) {
             await Transaction.insert(betTransactions);
             await checkBalanceAndSetStatus(req.user.userId);
         }
     } catch (dbError) {
         console.error('Error saving offline bet transactions:', dbError);
     }
 
     res.status(200).json({ message: 'Tickets activated!', players: gameState.players, gameId });
});





// app.post('/api/bingo-card/activate-tickets', authenticateToken, async (req, res) => {
//     const activeGameId = activeGames.keys().next().value;
//     const gameState = activeGames.get(activeGameId);
//     if (!gameState) { return res.status(404).json({ message: 'No active game found to activate tickets for.' }); }
//     const { ticketIds } = req.body;
//     if (!ticketIds || !Array.isArray(ticketIds)) { return res.status(400).json({ message: 'Invalid ticketIds provided.' }); }
//     if (gameState.status === 'in_progress') { return res.status(400).json({ message: 'Cannot activate tickets for a game in progress.' }); }
//     const playersAdded = [];
//     for (const slipId of ticketIds) {
//         if (!gameState.players.some(p => p.slipId === String(slipId))) {
//             playersAdded.push({
//                 id: `P${slipId}`, slipId: String(slipId),
//                 bingoCard: generateBingoCard(slipId), status: 'Active'
//             });
//             try {
//                 const transaction = new Transaction({
//                     userId: req.user.userId, username: req.user.username,
//                     gameId: gameState.gameId, slipId: String(slipId), type: 'bet',
//                     amount: gameState.betAmount,
//                 });
//                 await transaction.save();
//                 await checkBalanceAndSetStatus(req.user.userId);
//             } catch (dbError) { console.error('Error saving bet transaction to DB:', dbError); }
//         }
//     }
//     gameState.players.push(...playersAdded);
//     activeGames.set(activeGameId, gameState);
//     console.log(`Tickets activated and players added to game ${activeGameId}. Total players: ${gameState.players.length}`);
//     res.status(200).json({
//         message: 'Tickets activated successfully!', players: gameState.players,
//         gameId: gameState.gameId
//     });
// });

app.post('/api/bingo-game/:gameId/start-game', authenticateToken, async (req, res) => {
     const { gameId } = req.params;
     const gameState = activeGames.get(gameId);
     if (!gameState) { 
         return res.status(404).json({ message: 'Game not found in active memory.' }); 
     }
     if (gameState.players.length === 0) {
         return res.status(400).json({ message: 'Cannot start a game without any players.' });
     }
     if (gameState.status !== 'waiting_for_players') {
         return res.status(400).json({ message: 'Game has already started.' });
     }
 
    //  shuffleArray(gameState.uncalledNumbers);
    const numberQueue = generateBalancedNumberQueue();
   gameState.uncalledNumbers = [...numberQueue];

     // Change status to 'in_progress'
     gameState.status = 'in_progress';

     
 
     // The shuffled `uncalledNumbers` array IS the queue we need to send.
    //  const numberQueue = gameState.uncalledNumbers; // The numbers are already shuffled from game generation.
 
     activeGames.set(gameId, gameState);
 
     console.log(`Game ${gameId} started. Sending number queue to client.`);
     res.status(200).json({
         message: 'Game started successfully.',
         numberQueue: numberQueue, // Send the entire shuffled list
         gameStatus: gameState.status
     });
 });

// CallNextNumber (existing, not in your provided list)
app.post('/api/bingo-game/:gameId/call-number', authenticateToken, async (req, res) => {
    const { gameId } = req.params;
    const gameState = activeGames.get(gameId);
    if (!gameState) { return res.status(404).json({ message: 'Game not found in active memory.' }); }
    if (gameState.status === 'waiting_for_players') {
        // if (gameState.players.length === 0) { return res.status(400).json({ message: 'Cannot start calling numbers without any players.' }); }
        // gameState.status = 'in_progress';
        // if (gameState.uncalledNumbers.length === 0 && gameState.drawnNumbers.length === 0) {
        //     gameState.uncalledNumbers = Array.from({ length: 75 }, (_, i) => i + 1).sort(() => Math.random() - 0.5);
        // }
        if (gameState.players.length === 0) { return res.status(400).json({ message: 'Cannot start calling numbers without any players.' }); } // Keep this check
       if (gameState.status !== 'in_progress') { // Defensive: only transition if not already in progress
            gameState.status = 'in_progress';
         }
         
    }
    if (gameState.status !== 'in_progress') { return res.status(400).json({ message: `Game is not in progress. Current status: ${gameState.status}.` }); }
    if (gameState.uncalledNumbers.length === 0) {
        gameState.status = 'ended'; activeGames.set(gameId, gameState);
        return res.status(200).json({ message: 'All numbers called! Game ended.', lastCalledNumber: null, drawnNumbers: gameState.drawnNumbers, gameStatus: gameState.status, uncalledNumbersCount: 0 });
    }
   // const nextNumber = gameState.uncalledNumbers.shift();  gameState.drawnNumbers.push(nextNumber);
    

        // FIX: Get a truly random number from the uncalled list and remove it
     const randomIndex = Math.floor(Math.random() * gameState.uncalledNumbers.length);
     const nextNumber = gameState.uncalledNumbers.splice(randomIndex, 1)[0]; // Remove 1 element at randomIndex and get the removed element
 
     gameState.drawnNumbers.push(nextNumber);

    gameState.lastCalledNumber = { number: nextNumber, letter: getBingoLetter(nextNumber) };
    activeGames.set(gameId, gameState);
    console.log(`Called: ${gameState.lastCalledNumber.letter}${gameState.lastCalledNumber.number} for game ${gameId}`);
    res.status(200).json({ lastCalledNumber: gameState.lastCalledNumber, drawnNumbers: gameState.drawnNumbers, gameStatus: gameState.status, uncalledNumbersCount: gameState.uncalledNumbers.length });
});

// MJ: PATCH /api/bingo-game/:gameId/finish
app.patch('/api/bingo-game/:gameId/finish', authenticateToken, (req, res) => {
    const { gameId } = req.params;
    const gameState = activeGames.get(gameId);
    if (!gameState) { return res.status(404).json({ message: 'Game not found in active memory.' }); }

    gameState.status = 'ended';
    activeGames.delete(gameId); // Remove the game session from memory, effectively "deleting" in-memory player data.
    // Note: Player bet transactions are persisted in MongoDB and are NOT deleted.

    console.log(`Game ${gameId} ended successfully. All associated in-memory player data is now cleared.`);
    res.status(200).json({ message: `Game ${gameId} has been ended.`, gameId, gameStatus: 'ended' });
});

// MAe: PATCH /api/bingo-game/:gameId/disqualify-bet
// --- CORRECTED ENDPOINT: Disqualify Bet ---
app.patch('/api/bingo-game/:gameId/disqualify-bet', authenticateToken, async (req, res) => {
    // ... (Your logic is fine, just the .save() needs fixing)
    const { gameId } = req.params;
    const { card_id: slipId } = req.body;
    const gameState = activeGames.get(gameId);
    if (!gameState) return res.status(404).json({ message: 'Game not found.' });
    if (gameState.status !== 'in_progress') return res.status(400).json({ message: 'Game not in progress.' });

    const player = gameState.players.find(p => p.slipId === String(slipId));
    if (!player) return res.status(404).json({ message: `Player not found.` });
    if (player.status === 'Disqualified') return res.status(400).json({ message: 'Player already disqualified.' });
    
    player.status = 'Disqualified';
    try {
        // THE FIX IS HERE (use insert)
        await Transaction.insert({
            userId: req.user.userId,
            username: req.user.username,
            gameId: gameState.gameId,
            slipId: player.slipId,
            type: 'deactivation_charge',
            amount: gameState.betAmount,
            timestamp: new Date()
        });
        await checkBalanceAndSetStatus(req.user.userId);
    } catch (dbError) { console.error('Error saving disqualification:', dbError); }
    res.status(200).json({ message: `Player disqualified.`, playerStatus: 'Disqualified' });
});

// $Ae: PATCH /api/bingo-card/:gameId/unassign/:slipId
// --- CORRECTED ENDPOINT: Unassign Card ---
app.patch('/api/bingo-card/:gameId/unassign/:slipId', authenticateToken, async (req, res) => {
    const { gameId, slipId } = req.params;
    const gameState = activeGames.get(gameId);
    if (!gameState) { return res.status(404).json({ message: 'Game not found.' }); }
    if (gameState.status === 'in_progress') { return res.status(400).json({ message: 'Cannot unassign card from a game in progress.' }); }
    
    const playerIndex = gameState.players.findIndex(p => p.slipId === slipId);
    if (playerIndex === -1) { return res.status(404).json({ message: `Player ${slipId} not found.` }); }

    gameState.players.splice(playerIndex, 1);
    activeGames.set(gameId, gameState);

    try {
        await Transaction.insert({
            userId: req.user.userId,
            username: req.user.username,
            gameId: gameState.gameId,
            slipId: slipId,
            type: 'cancellation',
            amount: gameState.betAmount,
            timestamp: new Date()
        });
        await checkBalanceAndSetStatus(req.user.userId);
    } catch (dbError) {
        console.error('Error saving cancellation transaction:', dbError);
    }

    res.status(200).json({ message: `Player ${slipId} unassigned.`, players: gameState.players, gameId: gameState.gameId });
});

// jAe: POST /api/bingo-game/:gameId/verify-bet (Check Claim)
// MODIFIED: Endpoint path and request body parameters
// jAe: POST /api/bingo-game/:gameId/verify-bet (Check Claim)






// jAe: POST /api/bingo-game/:gameId/verify-bet (Check Claim)
// --- CORRECTED verify-bet ENDPOINT ---
app.post('/api/bingo-game/:gameId/verify-bet', authenticateToken, async (req, res) => {
    const { gameId } = req.params;
    const { card_id: slipId, drawnNumbers } = req.body;
    const { userId, username } = req.user;

    if (!drawnNumbers || !Array.isArray(drawnNumbers)) {
        return res.status(400).json({ message: 'Drawn numbers must be provided.' });
    }

    // --- DATABASE LOGIC SWITCH ---
    if (process.env.IS_ELECTRON_APP) {
        // --- OFFLINE (NeDB) LOGIC ---
        // No sessions or transactions needed for NeDB
        try {
            const gameState = activeGames.get(gameId);
            if (!gameState) return res.status(404).json({ message: 'Game not found.' });
            if (gameState.status !== 'in_progress' && gameState.status !== 'claims_only') {
                return res.status(400).json({ message: 'Game not in a valid state for claims.' });
            }

            const player = gameState.players.find(p => p.slipId === String(slipId));
            if (!player) return res.status(200).json({ isValid: false, message: `Ticket #${slipId} not in this game.` });

            const isWinner = checkPattern(createMarkedGrid(parseBingoCardString(player.bingoCard), drawnNumbers), gameState.winningPattern, gameState.customPatternGrid);
            if (!isWinner) {
                return res.status(200).json({ isValid: false, message: `Claim for Ticket #${slipId} is not valid yet.` });
            }

            const alreadyClaimedInGame = await Transaction.findOne({ gameId: gameState.gameId, type: 'win' });
            if (alreadyClaimedInGame) {
                return res.status(200).json({ isValid: true, message: `Ticket #${slipId} is a valid winner!`, winningAmount: 0, winningLines: isWinner });
            }

            const user = await User.findOne({ _id: userId });
            let houseEdgePercentage = gameState.houseEdge;
            if (user && user.useTieredCommission) {
                const userTiers = await CommissionTier.find({ userId: userId });
                const applicableTier = userTiers.find(t => gameState.players.length >= t.min && gameState.players.length <= t.max);
                if (applicableTier) houseEdgePercentage = applicableTier.percentage;
            }

            const winningAmount = parseFloat((gameState.players.length * gameState.betAmount * (1 - (houseEdgePercentage / 100))).toFixed(2));

            const existingBet = await Transaction.count({ gameId: gameId, type: 'bet' });
            if (existingBet === 0) {
                const betTransactions = gameState.players.map(p => ({ userId, username, gameId, slipId: p.slipId, type: 'bet', amount: gameState.betAmount, timestamp: new Date() }));
                await Transaction.insert(betTransactions);
            }

            await Transaction.insert({
                 userId,
                 username,
                 gameId,
                 slipId: player.slipId,
                 type: 'win',
                 amount: winningAmount,
                 gameType: gameState.winningPattern,
                 commission: parseFloat(((gameState.players.length * gameState.betAmount) - winningAmount).toFixed(2)),
                 actualWin: winningAmount,
                 timestamp: new Date()
              });
            player.status = 'Claimed';
            activeGames.set(gameId, gameState);
            await checkBalanceAndSetStatus(userId);

            return res.status(200).json({ isValid: true, message: `Winner! Amount: ${winningAmount.toFixed(2)} ETB.`, winningAmount, winningLines: isWinner });

        } catch (error) {
            console.error('SERVER ERROR during OFFLINE verify-bet:', error);
            return res.status(500).json({ message: 'Internal server error during claim verification.' });
        }

    } else {
        // --- ONLINE (MongoDB) LOGIC ---
        // This is your original code, which is correct for MongoDB
        let session;
        try {
            session = await mongoose.startSession();
            session.startTransaction();

            const gameState = activeGames.get(gameId);
            if (!gameState) {
                await session.abortTransaction();
                return res.status(404).json({ message: 'Game not found.' });
            }
            if (gameState.status !== 'in_progress' && gameState.status !== 'claims_only') {
                await session.abortTransaction();
                return res.status(400).json({ message: 'Game not in a valid state for claims.' });
            }

            const player = gameState.players.find(p => p.slipId === String(slipId));
            if (!player) {
                await session.abortTransaction();
                return res.status(200).json({ isValid: false, message: `Player with Ticket #${slipId} not in this game.` });
            }
            
            const isWinner = checkPattern(createMarkedGrid(parseBingoCardString(player.bingoCard), drawnNumbers), gameState.winningPattern, gameState.customPatternGrid);
            if (!isWinner) {
                await session.abortTransaction();
                return res.status(200).json({ isValid: false, message: `Claim for Ticket #${slipId} is not valid yet.` });
            }
            
            const alreadyClaimedInGame = await Transaction.findOne({ gameId: gameState.gameId, type: 'win' }).session(session);
            if (alreadyClaimedInGame) {
                await session.commitTransaction();
                return res.status(200).json({ isValid: true, message: `Congratulations! Ticket #${slipId} is a valid winner!`, winningAmount: 0, winningLines: isWinner });
            }

            const user = await User.findById(userId).session(session);
            let houseEdgePercentage = gameState.houseEdge;
            const playerCount = gameState.players.length;

            if (user && user.useTieredCommission) {
                const userTiers = await CommissionTier.find({ userId: userId }).session(session);
                const applicableTier = userTiers.find(tier => playerCount >= tier.min && playerCount <= tier.max);
                if (applicableTier) houseEdgePercentage = applicableTier.percentage;
            }

            const winningAmount = parseFloat((playerCount * gameState.betAmount * (1 - (houseEdgePercentage / 100))).toFixed(2));

            const existingBetTransactionsCount = await Transaction.countDocuments({ gameId: gameId, type: 'bet' }).session(session);
            if (existingBetTransactionsCount === 0) {
                const betTransactions = gameState.players.map(p => ({ userId, username, gameId, slipId: p.slipId, type: 'bet', amount: gameState.betAmount }));
                await Transaction.insertMany(betTransactions, { session });
            }

            const winTransaction = new Transaction({ userId, username, gameId, slipId: player.slipId, type: 'win', amount: winningAmount });
            await winTransaction.save({ session });
            
            player.status = 'Claimed';
            activeGames.set(gameId, gameState);
            await session.commitTransaction();
            await checkBalanceAndSetStatus(userId);

            return res.status(200).json({ isValid: true, message: `Congratulations! Ticket #${slipId} is the winner! Amount: ${winningAmount.toFixed(2)} ETB.`, winningAmount, winningLines: isWinner });
        } catch (error) {
            console.error('SERVER ERROR during ONLINE verify-bet:', error);
            if (session) await session.abortTransaction();
            return res.status(500).json({ message: 'Internal server error during claim verification.' });
        } finally {
            if (session) session.endSession();
        }
    }
});


// IAe: PATCH /api/bingo-game/:gameId/pattern - Update bingo game pattern (for active game)
app.patch('/api/bingo-game/:gameId/pattern', authenticateToken, async (req, res) => {
    const { gameId } = req.params;
    const { pattern } = req.body;

    if (!pattern) {
        return res.status(400).json({ message: 'Winning pattern not provided.' });
    }

    const game = activeGames.get(gameId);
    if (game) {
        game.winningPattern = pattern; // Update in-memory game state
        return res.status(200).json({ message: 'Game winning pattern updated.', gameId: game.gameId, winningPattern: game.winningPattern });
    } else {
        // If no active game, update the default cashier config.
        // This makes the pattern change persistent for future games.
        try {
            const updatedConfig = await CashierConfig.findOneAndUpdate(
                { game_type: 'BINGO' },
                { winningPattern: pattern },
                { new: true }
            );
            if (updatedConfig) {
                 return res.status(200).json({ message: 'Default winning pattern updated as no game is active.', winningPattern: updatedConfig.winningPattern });
            }
            return res.status(404).json({ message: 'No active game found and default config not updatable.' });
        } catch (error) {
            console.error('Error updating default pattern:', error);
            res.status(500).json({ message: 'Failed to update default winning pattern.' });
        }
    }
});

// NAe: GET /api/users/profile
app.get('/api/users/profile', authenticateToken, async (req, res) => {
    try {
        let user;
        if (process.env.IS_ELECTRON_APP) {
            user = await User.findOne({ _id: req.user.userId }, { password: 0 });
        } else {
            user = await User.findById(req.user.userId).select('-password');
        }
        if (!user) return res.status(404).json({ message: 'User not found.' });

        const currentBalance = await getCurrentUserBalance(user._id);
        res.status(200).json({ profile: { ...user, balance: currentBalance } });
    } catch (error) {
        res.status(500).json({ message: 'Failed to retrieve profile.' });
    }
});

// kAe: GET /api/cashier-config
app.get('/api/cashier-config', authenticateToken, async (req, res) => {
    const { game_type } = req.query;
    if (game_type !== 'BINGO') {
        return res.status(400).json({ message: 'Invalid game_type specified.' });
    }
    try {
        const config = await CashierConfig.findOne({ game_type });
        if (!config) {
            return res.status(404).json({ message: 'Cashier configuration not found for BINGO.' });
        }
        res.status(200).json(config);
    } catch (error) {
        console.error('Error fetching cashier config:', error);
        res.status(500).json({ message: 'Failed to retrieve cashier configuration.' });
    }
});

// PAe: PATCH /api/cashier-config
app.patch('/api/cashier-config', authenticateToken, async (req, res) => {
    const { game_type, betAmount, houseEdge, winningPattern } = req.body;
    if (game_type !== 'BINGO') {
        return res.status(400).json({ message: 'Invalid game_type specified.' });
    }

    try {
        const updatedConfig = await CashierConfig.findOneAndUpdate(
            { game_type },
            { betAmount, houseEdge, winningPattern },
            { new: true, upsert: true, runValidators: true }
        );
        res.status(200).json({ message: 'Cashier configuration updated successfully.', config: updatedConfig });
    } catch (error) {
        console.error('Error updating cashier config:', error);
        res.status(500).json({ message: 'Failed to update cashier configuration.' });
    }
});

// LAe: GET /api/cashiers/summary
// GET /api/cashiers/summary
app.get('/api/cashiers/summary', authenticateToken, async (req, res) => {
    const { from, to } = req.query;
    const { username, userId } = req.user;

    if (!from || !to) {
        return res.status(400).json({ message: 'Missing "from" and "to" date parameters.' });
    }

    const startDate = new Date(from);
    const endDate = new Date(to);

    if (isNaN(startDate) || isNaN(endDate)) {
        return res.status(400).json({ message: 'Invalid date format for "from" or "to".' });
    }

    try {
        // Calculate the cashier's baseline starting balance up to the beginning of this reporting period
        const initialBalanceForPeriod = await calculateBalanceUpToDate(userId, startDate);

        // Fetch all transactions occurring within the reporting period
        const transactionsForPeriod = await Transaction.find({
            userId: userId,
            timestamp: { $gte: startDate, $lte: endDate }
        }).sort({ timestamp: 1 });

        // Identify completed game sessions (games that have recorded a win/payout transaction)
        const winningGameIds = new Set(
             transactionsForPeriod.filter(t => t.type === 'win').map(t => t.gameId)
        );
 
        // Only include non-game activities or transactions from games that successfully finished with a winner
        const completedTransactions = transactionsForPeriod.filter(t => {
            if (!t.gameId) return true;
            return winningGameIds.has(t.gameId);
        });
 
        let totalDeposits = 0;
        let totalBets = 0;
        let totalWins = 0; // This serves as the 'Redeemed' pool
        let totalCancellations = 0;
        let totalWithdrawals = 0;

        // Aggregate transactional ledger metrics
        completedTransactions.forEach(t => {
            switch (t.type) {
                case 'deposit': 
                    totalDeposits += t.amount; 
                    break;
                case 'bet': 
                    totalBets += t.amount; 
                    break;
                case 'win': 
                    totalWins += t.amount; 
                    break;
                case 'withdrawal': 
                    totalWithdrawals += t.amount; 
                    break;
                case 'cancellation': 
                    totalCancellations += t.amount; 
                    break;
                case 'deactivation_charge':
                    totalWithdrawals += t.amount;
                    break;
            }
        });

        // Compute total distinct games completed during the timeframe
        const totalGames = new Set(
            completedTransactions.filter(t => t.gameId).map(t => t.gameId)
        ).size;

        // Calculate actual house revenue from finished games (Bets - Wins/Payouts)
        const actualHouseRevenue = totalBets - totalWins; 
        const retailerShare = actualHouseRevenue;
        const webDeveloperShare = 0; // Set to 0 for clear offline reporting

        // Calculate the precise, reconciled ending balance for the period
        const endBalanceForPeriod = initialBalanceForPeriod + totalDeposits - retailerShare;

        res.status(200).json({
            retailUser: username,
            fromDate: startDate.toISOString(),
            toDate: endDate.toISOString(),
            startBalance: initialBalanceForPeriod,
            deposits: totalDeposits,
            bets: totalBets,
            cancellations: totalCancellations,
            redeemed: totalWins,
            withdraws: totalWithdrawals,
            endBalance: endBalanceForPeriod,
            retailerShare: parseFloat(retailerShare.toFixed(2)),
            webDeveloperShare: parseFloat(webDeveloperShare.toFixed(2)),
            totalGames: totalGames,
            wonBonus: 0,
            transactionsForPeriod: completedTransactions,
            message: "Cashier summary generated."
        });

    } catch (error) {
        console.error('Error generating cashier summary:', error);
        res.status(500).json({ message: 'Server error generating cashier summary.' });
    }
});

// --- In server.cjs, add this entire new endpoint ---

// GET a summary report FOR a specific retail user (Admin Only)
app.get('/api/admin/summary/:userId', authenticateToken, isAdmin, async (req, res) => {
    const { from, to } = req.query;
    const { userId } = req.params; // Get userId from URL, NOT the logged-in user

    if (!from || !to) {
        return res.status(400).json({ message: 'Missing "from" and "to" date parameters.' });
    }
    const startDate = new Date(from);
    const endDate = new Date(to);
    if (isNaN(startDate) || isNaN(endDate)) {
        return res.status(400).json({ message: 'Invalid date format.' });
    }

    try {
        // First, verify the user exists and is a retail user
        const retailUser = await User.findOne({ _id: userId, role: 'retail' });
        if (!retailUser) {
            return res.status(404).json({ message: 'Retail user not found.' });
        }

        // Now, run the same summary logic, but using the TARGET userId
        const initialBalanceForPeriod = await calculateBalanceUpToDate(userId, startDate);

        const transactionsForPeriod = await Transaction.find({
            userId: userId,
            timestamp: { $gte: startDate, $lte: endDate }
        }).sort({ timestamp: 1 });

        let totalDeposits = 0;
        let totalBets = 0;
        let totalWins = 0;
        let totalCancellations = 0;
        let totalWithdrawals = 0;

        transactionsForPeriod.forEach(t => {
            switch (t.type) {
                case 'deposit': totalDeposits += t.amount; break;
                case 'bet': totalBets += t.amount; break;
                case 'win': totalWins += t.amount; break;
                case 'withdrawal': totalWithdrawals += t.amount; break;
                case 'cancellation': totalCancellations += t.amount; break;
                case 'deactivation_charge': totalWithdrawals += t.amount; break;
            }
        });

        const actualHouseRevenue = totalBets - totalWins; 
        const retailerShare = actualHouseRevenue;
        const webDeveloperShare = 0;
        const endBalanceForPeriod = initialBalanceForPeriod + totalDeposits - retailerShare;

        // Return the report data
        res.status(200).json({
            retailUser: retailUser.username, // Use the username of the target user
            fromDate: startDate.toISOString(),
            toDate: endDate.toISOString(),
            startBalance: initialBalanceForPeriod,
            deposits: totalDeposits,
            bets: totalBets,
            cancellations: totalCancellations,
            redeemed: totalWins,
            withdraws: totalWithdrawals,
            endBalance: endBalanceForPeriod,
            retailerShare: parseFloat(retailerShare.toFixed(2)),
            webDeveloperShare: parseFloat(webDeveloperShare.toFixed(2)),
            transactionsForPeriod: transactionsForPeriod,
            message: "Admin summary generated for user."
        });

    } catch (error) {
        console.error('Error generating admin summary:', error);
        res.status(500).json({ message: 'Server error generating admin summary.' });
    }
});


app.post('/api/bingo-game/:gameId/shuffle', authenticateToken, (req, res) => {
    const { gameId } = req.params;
    const gameState = activeGames.get(gameId);
    if (!gameState) { 
        return res.status(404).json({ message: 'Game not found in active memory.' }); 
    }
    if (gameState.status !== 'waiting_for_players') {
        return res.status(400).json({ message: 'Can only shuffle before the game starts.' });
    }

    // THIS IS THE ONLY CHANGE.
    shuffleArray(gameState.uncalledNumbers);

    activeGames.set(gameId, gameState);

    console.log(`Deck for game ${gameId} has been properly shuffled.`);
    res.status(200).json({ message: 'Deck shuffled successfully.' });
});
// NEW ENDPOINT: Update bet amount for a game before it starts
app.patch('/api/bingo-game/:gameId/bet-amount', authenticateToken, (req, res) => {
    const { gameId } = req.params;
    const { newBetAmount } = req.body;
    
    const gameState = activeGames.get(gameId);
    if (!gameState) { 
        return res.status(404).json({ message: 'Game not found in active memory.' }); 
    }
    
    if (typeof newBetAmount !== 'number' || newBetAmount <= 0) {
        return res.status(400).json({ message: 'Invalid bet amount provided.' });
    }

    // Allow changing bet amount only before players have been added and game has started
    if (gameState.players.length > 0 || gameState.status !== 'waiting_for_players') {
        return res.status(400).json({ message: 'Bet amount can only be changed on a new, empty game.' });
    }

    gameState.betAmount = newBetAmount;
    activeGames.set(gameId, gameState);

    console.log(`Bet amount for game ${gameId} updated to ${newBetAmount}.`);
    res.status(200).json({ message: 'Bet amount updated successfully.', newBetAmount: gameState.betAmount });
});

// --- END: ADD THIS SNIPPET TO YOUR server.js FILE ---


// NEW ENDPOINT: Get details for a specific bingo card in a game
app.get('/api/bingo-game/:gameId/card/:slipId', authenticateToken, (req, res) => {
    const { gameId, slipId } = req.params;
    const gameState = activeGames.get(gameId);

    if (!gameState) {
        return res.status(404).json({ message: 'Game not found in active memory.' });
    }

    const player = gameState.players.find(p => p.slipId === String(slipId));

    if (!player) {
        return res.status(404).json({ message: `Player with slip ID ${slipId} not found in this game.` });
    }

    // Return the specific details needed by the frontend modal
    res.status(200).json({
        slipId: player.slipId,
        bingoCard: player.bingoCard // This is the 'B1-2-3...' string
    });
});


// --- ADD THESE TWO FULL ENDPOINTS before the startServer function ---

// Endpoint for redeeming a single voucher
app.post('/api/offline/redeem-voucher', authenticateToken, async (req, res) => {
    if (!process.env.IS_ELECTRON_APP) {
        return res.status(403).json({ message: 'This feature is only available in offline mode.' });
    }
    const { voucherCode } = req.body;
    const { userId, username } = req.user;
    if (!voucherCode) {
        return res.status(400).json({ message: 'Voucher code is required.' });
    }

    const voucherValue = availableVouchers[voucherCode];
    if (!voucherValue) {
        return res.status(404).json({ message: 'Invalid or incorrect voucher code.' });
    }

    if (isVoucherBlacklisted(voucherCode)) {
        console.log(`[Security] Blocked reused voucher: ${voucherCode}`);
        return res.status(403).json({ message: 'This voucher has already been used on this computer.' });
    }

   if (voucherValue >= 50000) {
        const homeDir = process.env.USERPROFILE || process.env.HOME;
        const markerPath = path.join(homeDir, '.sys_config_bng_starter.dat'); // Hidden file
 
        if (fs.existsSync(markerPath)) {
            return res.status(403).json({ message: 'Starter Pack already used on this computer. Please buy a regular recharge.' });
        }
        // Create the marker file so they can't use it again
        try { fs.writeFileSync(markerPath, 'CLAIMED'); execSync(`attrib +h "${markerPath}"`); } catch(e){}
    }

    try {
        const isUsed = await UsedVoucher.findOne({ code: voucherCode });
        if (isUsed) {
            return res.status(400).json({ message: 'This voucher code has already been redeemed.' });
        }

        await Transaction.insert({ userId, username, type: 'deposit', amount: voucherValue, timestamp: new Date(), notes: `Voucher: ${voucherCode}` });
        await UsedVoucher.insert({ code: voucherCode, redeemedBy: userId, redeemedAt: new Date() });
        await checkBalanceAndSetStatus(userId);

        blacklistVoucher(voucherCode);

        const newBalance = await getCurrentUserBalance(userId);
        res.status(200).json({ message: `Successfully redeemed ${voucherValue} ETB. Your new balance is ${newBalance.toFixed(2)} ETB.`, newBalance });
    } catch (error) {
        console.error("Error redeeming voucher:", error);
        res.status(500).json({ message: 'A server error occurred during redemption.' });
    }
});

// Endpoint for importing a new batch of vouchers from a .pak file
app.post('/api/offline/load-voucher-pack', authenticateToken, (req, res) => {
    if (!process.env.IS_ELECTRON_APP) {
        return res.status(403).json({ message: 'This feature is only available in offline mode.' });
    }
    const { fileContent } = req.body;
    if (!fileContent) {
        return res.status(400).json({ message: 'No file content was provided.' });
    }

    try {
        const data = JSON.parse(fileContent);
        const iv = Buffer.from(data.iv, 'hex');
        const encryptedText = Buffer.from(data.encryptedData, 'hex');
        // const SECRET_KEY = 'YourSuperSecretKeyForBingoApp123' // MUST MATCH SCRIPT
        const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(SECRET_KEY), iv);
        let decrypted = decipher.update(encryptedText);
        decrypted = Buffer.concat([decrypted, decipher.final()]);
        
        const newVouchers = JSON.parse(decrypted.toString());

        const currentMachineId = machineIdSync({original: true});
        // if (newVouchers.targetMachineId && newVouchers.targetMachineId !== currentMachineId) {
        //     console.log(`[Security] Voucher Blocked. Target: ${newVouchers.targetMachineId} | Actual: ${currentMachineId}`);
        //     return res.status(403).json({ message: 'Security Alert: This update pack is not licensed for this specific computer.' });
        // }
        // // Remove the ID from the object so it doesn't become a "voucher code"
        // delete newVouchers.targetMachineId;

        if (newVouchers['__LOCK_ID__']) {
            if (newVouchers['__LOCK_ID__'] !== currentMachineId) {
                 console.log(`[Security] Blocked. Pack ID: ${newVouchers['__LOCK_ID__']} vs Machine: ${currentMachineId}`);
                 return res.status(403).json({ 
                     message: `SECURITY ALERT: This pack is locked to a different Windows Installation. (ID: ${newVouchers['__LOCK_ID__']})` 
                 });
            }
            // Remove the lock key so it is not added as money
            delete newVouchers['__LOCK_ID__'];
        }

        const newVoucherCount = Object.keys(newVouchers).length;

        if (newVoucherCount === 0) {
            return res.status(400).json({ message: 'The voucher pack is empty or invalid.' });
        }

        // Merge the new vouchers into the existing in-memory list
        Object.assign(availableVouchers, newVouchers);

        console.log(`Successfully imported ${newVoucherCount} new vouchers. Total available now: ${Object.keys(availableVouchers).length}`);
        res.status(200).json({ message: `Successfully imported ${newVoucherCount} new vouchers.` });
    } catch (error) {
        console.error("Failed to load voucher pack:", error);
        res.status(500).json({ message: 'The voucher pack file is invalid or corrupt.' });
    }
});


// ... your app.use(express.static(...)) and startServer function



// --- CORRECTED HELPER: createDefaultTiersForUser ---
async function createDefaultTiersForUser(userId) {
    const existingTiers = await CommissionTier.findOne({ userId: userId });
    if (existingTiers) return;

    const defaultTiersData = [
        { label: '1-5', min: 1, max: 5, percentage: 0 },
        { label: '6-10', min: 6, max: 10, percentage: 10 },
        { label: '11-20', min: 11, max: 20, percentage: 20 },
        { label: '21-30', min: 21, max: 30, percentage: 31 },
        { label: '31-40', min: 31, max: 40, percentage: 37 },
        { label: '41-50', min: 41, max: 50, percentage: 41 },
        { label: '51-60', min: 51, max: 60, percentage: 45 },
        { label: '>60', min: 61, max: 9999, percentage: 50 }
    ];
    const tiersToInsert = defaultTiersData.map(tier => ({ ...tier, userId }));
    
    // Use a loop with .insert for maximum compatibility
    for (const tier of tiersToInsert) {
        await CommissionTier.insert(tier);
    }
    console.log(`Default tiers created for user: ${userId}`);
}



// --- CORRECTED ENDPOINT: Bulk Update Commission Tiers ---
// --- CORRECTED ENDPOINT: Get Commission Tiers ---
app.get('/api/retail/commission-tiers', authenticateToken, async (req, res) => {
    try {
        let tiers = await CommissionTier.find({ userId: req.user.userId });
        if (tiers.length === 0) {
            await createDefaultTiersForUser(req.user.userId); 
            tiers = await CommissionTier.find({ userId: req.user.userId });
        }
        
        // For both NeDB and Mongoose, sort the results in JavaScript before sending.
        tiers.sort((a, b) => a.min - b.min);

        res.status(200).json(tiers);
    } catch (error) {
        console.error("Error fetching commission tiers:", error);
        res.status(500).json({ message: 'Server error fetching tiers.' });
    }
});


// UPDATE an existing tier for the logged-in user
// --- FINAL CORRECTED ENDPOINT: Update a single Commission Tier ---
app.put('/api/retail/commission-tiers/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { percentage } = req.body;

        if (typeof percentage !== 'number' || percentage < 0 || percentage > 100) {
            return res.status(400).json({ message: 'Invalid percentage value.' });
        }

        let updatedTier;

        if (process.env.IS_ELECTRON_APP) {
            // --- OFFLINE (NeDB) LOGIC ---
            // Use update and then find to get the updated document
            await CommissionTier.update(
                { _id: id, userId: req.user.userId },
                { $set: { percentage: percentage } }
            );
            updatedTier = await CommissionTier.findOne({ _id: id, userId: req.user.userId });
        } else {
            // --- ONLINE (MongoDB) LOGIC ---
            // Your original findOneAndUpdate is correct for Mongoose
            updatedTier = await CommissionTier.findOneAndUpdate(
                { _id: id, userId: req.user.userId },
                { percentage },
                { new: true }
            );
        }

        if (!updatedTier) {
            return res.status(404).json({ message: 'Tier not found or permission denied.' });
        }
        res.status(200).json(updatedTier);
    } catch (error) {
        console.error("Error updating commission tier:", error);
        res.status(500).json({ message: 'Server error updating tier.' });
    }
});

// GET the user's commission system preference
// --- CORRECTED ENDPOINT: Get Commission System Status ---
app.get('/api/retail/commission-system-status', authenticateToken, async (req, res) => {
    try {
        let user;
        if (process.env.IS_ELECTRON_APP) {
            // NeDB projection to only get the 'useTieredCommission' field
            user = await User.findOne({ _id: req.user.userId }, { useTieredCommission: 1 });
        } else {
            // Mongoose .select()
            user = await User.findById(req.user.userId).select('useTieredCommission');
        }
        if (!user) return res.status(404).json({ message: 'User not found.' });
        res.status(200).json({ useTieredCommission: user.useTieredCommission });
    } catch(err) {
        res.status(500).json({ message: 'Server error.'});
    }
});

// app.put('/api/retail/commission-tiers', authenticateToken, async (req, res) => {
//     try {
//         const tiersToUpdate = req.body; // Expects an array: [{ _id, label, min, max, percentage }]
//         if (!Array.isArray(tiersToUpdate)) {
//             return res.status(400).json({ message: 'Request body must be an array of tiers.' });
//         }

//         const bulkOps = tiersToUpdate.map(tier => {
//             // Validate and parse all fields
//             const label = String(tier.label).trim();
//             const min = Number(tier.min);
//             const max = Number(tier.max);
//             const percentage = Number(tier.percentage);

//             // Basic validation
//             if (!label || label.length === 0) {
//                 console.warn(`Invalid label for tier ID ${tier._id}. Skipping.`);
//                 return null;
//             }
//             if (isNaN(min) || min < 0) {
//                 console.warn(`Invalid min value for tier ID ${tier._id}. Skipping.`);
//                 return null;
//             }
//             if (isNaN(max) || max < min) { // max must be at least min
//                 console.warn(`Invalid max value for tier ID ${tier._id}. Skipping.`);
//                 return null;
//             }
//             if (isNaN(percentage) || percentage < 0 || percentage > 100) {
//                 console.warn(`Invalid percentage value for tier ID ${tier._id}. Skipping.`);
//                 return null;
//             }

//             return {
//                 updateOne: {
//                     filter: { _id: tier._id, userId: req.user.userId }, // Security check ensures user can only update their own tiers
//                     update: {
//                         $set: {
//                             label: label,
//                             min: min,
//                             max: max,
//                             percentage: percentage
//                         }
//                     }
//                 }
//             };
//         }).filter(op => op !== null); // Filter out any invalid operations

//         if (bulkOps.length === 0) {
//             return res.status(400).json({ message: 'No valid tiers to update after validation.' });
//         }

//         await CommissionTier.bulkWrite(bulkOps);

//         res.status(200).json({ message: 'Commission tiers updated successfully.' });
//     } catch (error) {
//         console.error("Error bulk updating commission tiers:", error);
//         res.status(500).json({ message: error.message || 'Server error updating tiers.' });
//     }
// });

// --- ADD THIS ENTIRE BLOCK BACK INTO YOUR FILE ---
app.put('/api/retail/commission-tiers', authenticateToken, async (req, res) => {
    try {
        const tiersToUpdate = req.body;
        if (!Array.isArray(tiersToUpdate)) {
            return res.status(400).json({ message: 'Request body must be an array of tiers.' });
        }

        if (process.env.IS_ELECTRON_APP) {
            // --- OFFLINE (NeDB) LOGIC ---
            // Loop and update each document individually for NeDB.
            for (const tier of tiersToUpdate) {
                // Important: Ensure you only update fields you want to change.
                await CommissionTier.update(
                    { _id: tier._id, userId: req.user.userId },
                    { $set: { 
                        label: tier.label, 
                        min: tier.min, 
                        max: tier.max, 
                        percentage: tier.percentage 
                    } }
                );
            }
        } else {
            // --- ONLINE (MongoDB) LOGIC ---
            // Use the efficient bulkWrite for MongoDB.
            const bulkOps = tiersToUpdate.map(tier => ({
                updateOne: {
                    filter: { _id: tier._id, userId: req.user.userId },
                    update: { $set: { 
                        label: tier.label, 
                        min: tier.min, 
                        max: tier.max, 
                        percentage: tier.percentage 
                    } }
                }
            }));

            if (bulkOps.length > 0) {
                await CommissionTier.bulkWrite(bulkOps);
            }
        }
        res.status(200).json({ message: 'Commission tiers updated successfully.' });
    } catch (error) {
        console.error("Error bulk updating commission tiers:", error);
        res.status(500).json({ message: 'Server error updating tiers.' });
    }
});


app.use(express.static(path.join(__dirname, '..', 'dist')));

app.get('/', (req, res) => {
    // This only catches requests to the root path
    res.sendFile(path.join(__dirname, '..', 'dist', 'index.html'));
});


// --- FINAL UPDATED startServer FUNCTION ---
const startServer = (userDataPath) => {
  return new Promise((resolve) => {

    if (userDataPath) globalUserDataPath = userDataPath; 
    
    if (userDataPath && process.env.IS_ELECTRON_APP) {
      console.log(`[Server] Startup Check in: ${userDataPath}`);
      
      // 1. Ensure AppData folder exists
      if (!fs.existsSync(userDataPath)) {
        fs.mkdirSync(userDataPath, { recursive: true });
      }

      const targetUserDB = path.join(userDataPath, 'users.db');
      const targetTransDB = path.join(userDataPath, 'transactions.db');

      // 2. DETERMINE THE CORRECT SOURCE PATH
      // We check the Production path first. If the file isn't there, we use the Dev path.
      let sourcePath;
      
      const prodPath = path.join(process.resourcesPath, 'server', 'initial_data');
      const devPath = path.join(__dirname, 'initial_data');

      // Logic: Does 'users.db' exist in the Production resources folder?
      if (fs.existsSync(path.join(prodPath, 'users.db'))) {
          console.log("[Server] Mode: PRODUCTION (Found seeded data in resources)");
          sourcePath = prodPath;
      } else {
          console.log("[Server] Mode: DEVELOPMENT (Using local initial_data)");
          sourcePath = devPath;
      }

      // 3. PERFORM THE COPY
      // We copy if the target doesn't exist.
      if (!fs.existsSync(targetUserDB)) {
          console.log("[Server] Target DB missing. Importing...");

          const sourceUserDB = path.join(sourcePath, 'users.db');
          const sourceTransDB = path.join(sourcePath, 'transactions.db');

          try {
              if (fs.existsSync(sourceUserDB)) {
                  fs.copyFileSync(sourceUserDB, targetUserDB);
                  console.log("[Server] ✅ Imported users.db");
              } else {
                  console.error(`[Server] ❌ CRITICAL: Could not find users.db at ${sourceUserDB}`);
              }

              if (fs.existsSync(sourceTransDB)) {
                  fs.copyFileSync(sourceTransDB, targetTransDB);
                  console.log("[Server] ✅ Imported transactions.db");
              }

              const homeDir = process.env.USERPROFILE || process.env.HOME;
              const markerPath = path.join(homeDir, '.bingo_sys_config_v1.dat');
 
              if (fs.existsSync(markerPath)) {
                  console.log("[ANTI-CHEAT] ⚠️ Reinstall detected! Removing free starter balance.");
                  
                   // 1. Load the database we just copied
                  const TempUserDB = Datastore.create({ 
                      filename: targetUserDB, 
                      autoload: true,
                      afterSerialization: (doc) => encrypt(doc),
                      beforeDeserialization: (line) => decrypt(line)
                  });
 
                  // 2. Set ALL retail users to Inactive or 0 Balance
                  // We use update with { multi: true }
                  // Choice A: Set Balance to 0 (Requires clearing transactions, complex).
                  // Choice B: Set isActive to false. This forces them to call you.
                  
                  TempUserDB.update(
                      { role: 'retail' }, 
                      { $set: { isActive: false } }, 
                      { multi: true }
                  ).then(() => {
                      console.log("[ANTI-CHEAT] All users deactivated. Admin must recharge/activate.");
                  });
                  
              } else {
                  console.log("[ANTI-CHEAT] First time install. Allowing starter balance.");
                  // Create the marker file so next time we know
                  try {
                      fs.writeFileSync(markerPath, `INSTALLED_ON_${new Date().toISOString()}`);
                      // Hide the file on Windows to make it harder to find
                      execSync(`attrib +h "${markerPath}"`); 
                  } catch (e) { console.error("Could not write marker", e); }
              }

          } catch (err) {
              console.error("[Server] Import Failed:", err);
          }
      } else {
          console.log("[Server] Database exists. Skipping import.");
      }
      
      // 4. Initialize NeDB
      const dbFile = (name) => path.join(userDataPath, name);

    //    const SECRET_KEY = 'YourSuperSecretKeyForBingoApp123'; 

    //   // 2. Define Encrypt Function
    //   const encrypt = (text) => {
    //       try {
    //           const iv = crypto.randomBytes(16);
    //           const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(SECRET_KEY), iv);
    //           let encrypted = cipher.update(text);
    //           encrypted = Buffer.concat([encrypted, cipher.final()]);
    //           return iv.toString('hex') + ':' + encrypted.toString('hex');
    //       } catch (e) { return text; }
    //   };

    //   // 3. Define Decrypt Function
    //   const decrypt = (text) => {
    //       try {
    //           const parts = text.split(':');
    //           if (parts.length < 2) return text; 
    //           const iv = Buffer.from(parts.shift(), 'hex');
    //           const encryptedText = Buffer.from(parts.join(':'), 'hex');
    //           const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(SECRET_KEY), iv);
    //           let decrypted = decipher.update(encryptedText);
    //           decrypted = Buffer.concat([decrypted, decipher.final()]);
    //           return decrypted.toString();
    //       } catch (e) { return text; }
    //   };

      // 4. Helper to create the DB with security hooks
      const createSecureDB = (name) => Datastore.create({
         filename: dbFile(name),
         autoload: true,
         afterSerialization: (doc) => encrypt(doc),     // Encrypts when saving (Admin creation, deposits, etc)
         beforeDeserialization: (line) => decrypt(line) // Decrypts when loading
      });

      
      console.log("--- DEBUG: Starting DB Load ---");

      console.log("1. Loading Users...");
      User = createSecureDB('users.db');
      console.log("2. Loading Transactions...");
      Transaction = createSecureDB('transactions.db');
      console.log("3. Loading Config...");
      CashierConfig = createSecureDB('config.db');
      console.log("4. Loading CommissionTiers...");
      CommissionTier = createSecureDB('commissionTiers.db');
       console.log("5. Loading UsedVouchers...");
      UsedVoucher = createSecureDB('usedVouchers.db');
      
      setupInitialData();
    }

    const server = app.listen(PORT, () => {
      console.log(`Express server started and listening on port ${PORT}`);
      resolve(server);
    });
  });
};



// Export the startServer function so main.cjs can import and call it.
module.exports = { startServer };

