const { PDFParse } = require('pdf-parse');

class PDFParser {
  constructor() {
    this.issuers = {
      chase: this.parseChaseStatement.bind(this),
      amex: this.parseAmexStatement.bind(this),
      citi: this.parseCitiStatement.bind(this),
      discover: this.parseDiscoverStatement.bind(this),
      'capital-one': this.parseCapitalOneStatement.bind(this)
    };
  }

  async parse(dataBuffer) {
    try {
      const parser = new PDFParse({ data: dataBuffer });
      const result = await parser.getText();
      const text = result.text;
      await parser.destroy();

      // Detect issuer
      const issuer = this.detectIssuer(text);
      
      // Parse based on issuer
      let parsedData;
      if (issuer && this.issuers[issuer]) {
        parsedData = await this.issuers[issuer](text);
      } else {
        // Try generic parsing
        parsedData = await this.parseGenericStatement(text);
      }

      return {
        issuer: issuer || 'Unknown',
        rawText: text,
        ...parsedData
      };
    } catch (error) {
      throw new Error(`PDF parsing failed: ${error.message}`);
    }
  }

  detectIssuer(text) {
    const issuerPatterns = {
      'Chase': /chase|jpmorgan|jpmorganchase/i,
      'American Express': /american express|amex/i,
      'Citi': /citi|citicards/i,
      'Discover': /discover/i,
      'Capital One': /capital one|capitalone/i
    };

    for (const [issuer, pattern] of Object.entries(issuerPatterns)) {
      if (pattern.test(text)) {
        return issuer;
      }
    }
    return 'Unknown';
  }

  parseChaseStatement(text) {
    const data = {
      cardLastFourDigits: this.extractPattern(text, /(?:card ending|account ending|\.\.\.)\s*(\d{4})/i),
      statementDate: this.extractDate(text, /statement date[\s:]*(\w+ \d{1,2}, \d{4})/i),
      paymentDueDate: this.extractDate(text, /payment due date[\s:]*(\w+ \d{1,2}, \d{4})/i),
      totalBalance: this.extractAmount(text, /(?:new balance|total balance|balance)[\s:]*\$?([0-9,]+\.\d{2})/i),
      minimumPayment: this.extractAmount(text, /(?:minimum payment|minimum due)[\s:]*\$?([0-9,]+\.\d{2})/i),
      creditLimit: this.extractAmount(text, /(?:credit limit|credit line)[\s:]*\$?([0-9,]+\.\d{2})/i),
      transactions: this.extractTransactions(text)
    };

    return data;
  }

  parseAmexStatement(text) {
    const data = {
      cardLastFourDigits: this.extractPattern(text, /(?:card member|card|account).*?(\d{4})/i),
      statementDate: this.extractDate(text, /statement date[\s:]*(\w+ \d{1,2}, \d{4})/i),
      paymentDueDate: this.extractDate(text, /(?:payment due|please pay by)[\s:]*(\w+ \d{1,2}, \d{4})/i),
      totalBalance: this.extractAmount(text, /(?:new balance|amount due|total)[\s:]*\$?([0-9,]+\.\d{2})/i),
      minimumPayment: this.extractAmount(text, /(?:minimum payment|minimum due)[\s:]*\$?([0-9,]+\.\d{2})/i),
      transactions: this.extractTransactions(text)
    };

    return data;
  }

  parseCitiStatement(text) {
    const data = {
      cardLastFourDigits: this.extractPattern(text, /(?:account ending|card ending|\.\.\.)\s*(\d{4})/i),
      statementDate: this.extractDate(text, /statement date[\s:]*(\w+ \d{1,2}, \d{4})/i),
      paymentDueDate: this.extractDate(text, /(?:payment due|due date)[\s:]*(\w+ \d{1,2}, \d{4})/i),
      totalBalance: this.extractAmount(text, /(?:new balance|balance)[\s:]*\$?([0-9,]+\.\d{2})/i),
      minimumPayment: this.extractAmount(text, /(?:minimum payment|minimum due)[\s:]*\$?([0-9,]+\.\d{2})/i),
      creditLimit: this.extractAmount(text, /(?:credit limit|credit line)[\s:]*\$?([0-9,]+\.\d{2})/i),
      transactions: this.extractTransactions(text)
    };

    return data;
  }

  parseDiscoverStatement(text) {
    const data = {
      cardLastFourDigits: this.extractPattern(text, /(?:account|card).*?(\d{4})/i),
      statementDate: this.extractDate(text, /statement date[\s:]*(\w+ \d{1,2}, \d{4})/i),
      paymentDueDate: this.extractDate(text, /(?:payment due|due date)[\s:]*(\w+ \d{1,2}, \d{4})/i),
      totalBalance: this.extractAmount(text, /(?:balance|amount due)[\s:]*\$?([0-9,]+\.\d{2})/i),
      minimumPayment: this.extractAmount(text, /(?:minimum payment|minimum due)[\s:]*\$?([0-9,]+\.\d{2})/i),
      transactions: this.extractTransactions(text)
    };

    return data;
  }

  parseCapitalOneStatement(text) {
    const data = {
      cardLastFourDigits: this.extractPattern(text, /(?:account ending|card ending|\.\.\.)\s*(\d{4})/i),
      statementDate: this.extractDate(text, /statement date[\s:]*(\w+ \d{1,2}, \d{4})/i),
      paymentDueDate: this.extractDate(text, /(?:payment due|due date)[\s:]*(\w+ \d{1,2}, \d{4})/i),
      totalBalance: this.extractAmount(text, /(?:new balance|balance)[\s:]*\$?([0-9,]+\.\d{2})/i),
      minimumPayment: this.extractAmount(text, /(?:minimum payment|minimum due)[\s:]*\$?([0-9,]+\.\d{2})/i),
      creditLimit: this.extractAmount(text, /(?:credit limit|credit line)[\s:]*\$?([0-9,]+\.\d{2})/i),
      transactions: this.extractTransactions(text)
    };

    return data;
  }

  parseGenericStatement(text) {
    return {
      cardLastFourDigits: this.extractPattern(text, /(?:card|account).*?(\d{4})/i),
      statementDate: this.extractDate(text, /(?:statement|billing).*?(?:date|period).*?(\w+ \d{1,2}, \d{4})/i),
      paymentDueDate: this.extractDate(text, /(?:payment|due).*?(?:date|by).*?(\w+ \d{1,2}, \d{4})/i),
      totalBalance: this.extractAmount(text, /(?:balance|amount|due).*?\$?([0-9,]+\.\d{2})/i),
      minimumPayment: this.extractAmount(text, /(?:minimum|min).*?\$?([0-9,]+\.\d{2})/i),
      transactions: this.extractTransactions(text)
    };
  }

  extractPattern(text, pattern) {
    const match = text.match(pattern);
    return match ? match[1] : null;
  }

  extractDate(text, pattern) {
    const match = text.match(pattern);
    if (match) {
      const dateStr = match[1];
      const date = new Date(dateStr);
      return isNaN(date.getTime()) ? null : date;
    }
    return null;
  }

  extractAmount(text, pattern) {
    const match = text.match(pattern);
    if (match) {
      const amountStr = match[1].replace(/,/g, '');
      const amount = parseFloat(amountStr);
      return isNaN(amount) ? null : amount;
    }
    return null;
  }

  extractTransactions(text) {
    const transactions = [];
    const lines = text.split('\n');
    
    // Simple transaction pattern - can be improved based on specific formats
    const transactionPattern = /^(\d{1,2}\/\d{1,2})\s+(.+?)\s+(-?\$[0-9,]+\.\d{2})/;
    
    for (const line of lines) {
      const match = line.match(transactionPattern);
      if (match) {
        transactions.push({
          date: new Date(match[1] + '/' + new Date().getFullYear()),
          description: match[2].trim(),
          amount: parseFloat(match[3].replace(/[$,]/g, ''))
        });
      }
    }
    
    return transactions;
  }
}

module.exports = PDFParser;