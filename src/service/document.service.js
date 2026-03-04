import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import * as docx from 'docx';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { aiService } from './ai.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class DocumentService {
    async generateAIAnalysis(reportData, type) {
        const prompt = `You are a financial analyst. Analyze this financial data and provide a concise, professional executive summary, highlighting key insights, risks, and recommendations for this ${type} report. Structure it neatly.\n\nData:\n${JSON.stringify(reportData, null, 2)}`;
        try {
            const completion = await aiService.generateChatCompletion(
                [{ role: 'user', content: prompt }],
                'tax',
                { maxTokens: 800 }
            );
            return completion.content;
        } catch (e) {
            console.error('AI analysis failed:', e);
            return 'AI analysis could not be generated at this time.';
        }
    }

    getPublicDir() {
        const dir = path.join(__dirname, '../../public/reports');
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        return dir;
    }

    async generatePDF(reportData, type, year, filename) {
        return new Promise(async (resolve, reject) => {
            try {
                const doc = new PDFDocument();
                const filePath = path.join(this.getPublicDir(), filename);
                const stream = fs.createWriteStream(filePath);

                doc.pipe(stream);

                // Header
                doc.fontSize(20).text(`Rubric - ${type.toUpperCase()} Report ${year}`, { align: 'center' });
                doc.moveDown();

                // AI Analysis
                const aiAnalysis = await this.generateAIAnalysis(reportData, type);
                doc.fontSize(14).text('Executive Summary (AI Insights)', { underline: true });
                doc.moveDown(0.5);
                doc.fontSize(10).text(aiAnalysis);
                doc.moveDown();

                // Data Dump
                doc.fontSize(14).text('Financial Data', { underline: true });
                doc.moveDown(0.5);
                doc.fontSize(8).text(JSON.stringify(reportData, null, 2));

                doc.end();
                stream.on('finish', () => resolve(`/reports/${filename}`));
                stream.on('error', reject);
            } catch (err) {
                reject(err);
            }
        });
    }

    async generateExcel(reportData, type, year, filename) {
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Report Summary');

        // AI Analysis
        const aiAnalysis = await this.generateAIAnalysis(reportData, type);
        sheet.addRow(['EXECUTIVE SUMMARY (AI INSIGHTS)']);
        sheet.addRow([aiAnalysis]);
        sheet.addRow([]);

        sheet.addRow(['REPORT DATA']);
        sheet.addRow([JSON.stringify(reportData)]);

        // Optionally create another sheet for parsed data, but stringified is a start
        const dataSheet = workbook.addWorksheet('Raw Data');
        if (reportData.financials) {
            dataSheet.addRow(['Metric', 'Value']);
            for (const [k, v] of Object.entries(reportData.financials)) {
                dataSheet.addRow([k, v]);
            }
        } else if (reportData.monthlyBreakdown) {
            dataSheet.addRow(['Month', 'Income', 'Expenses', 'Transactions']);
            reportData.monthlyBreakdown.forEach(r => {
                dataSheet.addRow([r.month_name, r.income, r.expenses, r.transaction_count]);
            });
        }

        const filePath = path.join(this.getPublicDir(), filename);
        await workbook.xlsx.writeFile(filePath);

        return `/reports/${filename}`;
    }

    async generateWord(reportData, type, year, filename) {
        const { Document, Packer, Paragraph, TextRun, HeadingLevel } = docx;

        const aiAnalysis = await this.generateAIAnalysis(reportData, type);

        const doc = new Document({
            sections: [{
                properties: {},
                children: [
                    new Paragraph({
                        text: `Rubric - ${type.toUpperCase()} Report ${year}`,
                        heading: HeadingLevel.TITLE,
                    }),
                    new Paragraph({
                        text: "Executive Summary (AI Insights)",
                        heading: HeadingLevel.HEADING_1,
                    }),
                    new Paragraph({
                        children: [new TextRun(aiAnalysis)],
                    }),
                    new Paragraph({
                        text: "Financial Data Summary",
                        heading: HeadingLevel.HEADING_1,
                    }),
                    new Paragraph({
                        children: [new TextRun(JSON.stringify(reportData, null, 2))],
                    }),
                ],
            }],
        });

        const buffer = await Packer.toBuffer(doc);
        const filePath = path.join(this.getPublicDir(), filename);
        fs.writeFileSync(filePath, buffer);
        return `/reports/${filename}`;
    }
}

export default new DocumentService();
