const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const pdfParse = require('pdf-parse');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(express.static(path.join(__dirname, 'public')));
app.use('/pdfs', express.static(path.join(__dirname, 'pdfs')));

const PDF_DIR = path.join(__dirname, 'pdfs');
const PUBLIC_DIR = path.join(__dirname, 'public');

if (!fs.existsSync(PDF_DIR)) {
  fs.mkdirSync(PDF_DIR, { recursive: true });
}

if (!fs.existsSync(PUBLIC_DIR)) {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
}

app.get('/api/pdfs', (req, res) => {
  try {
    const files = fs.readdirSync(PDF_DIR)
      .filter(file => file.toLowerCase().endsWith('.pdf'))
      .map(file => ({
        name: file,
        path: `/pdfs/${file}`,
        size: fs.statSync(path.join(PDF_DIR, file)).size
      }));
    res.json({ success: true, files });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/api/pdfs/:filename/content', async (req, res) => {
  try {
    const filename = req.params.filename;
    const filePath = path.join(PDF_DIR, filename);
    
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'File not found' });
    }
    
    const dataBuffer = fs.readFileSync(filePath);
    const pdfData = await pdfParse(dataBuffer);
    
    res.json({ 
      success: true, 
      content: pdfData.text,
      numpages: pdfData.numpages,
      info: pdfData.info
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
  console.log(`PDF文件目录: ${PDF_DIR}`);
  console.log(`公共文件目录: ${PUBLIC_DIR}`);
});
