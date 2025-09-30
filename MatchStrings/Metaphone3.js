/**
 * Metaphone3.js - JavaScript implementation of Metaphone3 phonetic algorithm
 * Based on the original Metaphone3 algorithm by Lawrence Philips
 * Simplified version for address matching
 */

function Metaphone3() {
    this.word = '';
    this.metaph = '';
    this.altMetaph = '';
    this.current = 0;
    this.last = 0;
    this.length = 0;
    
    // Vowels
    this.vowels = 'AEIOUY';
    
    this.SetWord = function(word) {
        if (!word) {
            this.word = '';
            this.length = 0;
            return;
        }
        this.word = word.toUpperCase();
        this.length = this.word.length;
        this.current = 0;
        this.last = this.length - 1;
        this.metaph = '';
        this.altMetaph = '';
    };
    
    this.Encode = function() {
        if (this.length === 0) {
            this.metaph = '';
            this.altMetaph = '';
            return;
        }
        
        // Skip initial silent letters
        this.current = this.skipSilentStart();
        
        // Process each character
        while (this.current <= this.last) {
            var ch = this.charAt(this.current);
            
            switch (ch) {
                case 'B':
                    this.encodeB();
                    break;
                case 'C':
                    this.encodeC();
                    break;
                case 'D':
                    this.encodeD();
                    break;
                case 'F':
                    this.encodeF();
                    break;
                case 'G':
                    this.encodeG();
                    break;
                case 'H':
                    this.encodeH();
                    break;
                case 'J':
                    this.encodeJ();
                    break;
                case 'K':
                    this.encodeK();
                    break;
                case 'L':
                    this.encodeL();
                    break;
                case 'M':
                    this.encodeM();
                    break;
                case 'N':
                    this.encodeN();
                    break;
                case 'P':
                    this.encodeP();
                    break;
                case 'Q':
                    this.encodeQ();
                    break;
                case 'R':
                    this.encodeR();
                    break;
                case 'S':
                    this.encodeS();
                    break;
                case 'T':
                    this.encodeT();
                    break;
                case 'V':
                    this.encodeV();
                    break;
                case 'W':
                    this.encodeW();
                    break;
                case 'X':
                    this.encodeX();
                    break;
                case 'Y':
                    this.encodeY();
                    break;
                case 'Z':
                    this.encodeZ();
                    break;
                default:
                    if (this.isVowel(ch)) {
                        this.encodeVowel();
                    } else {
                        this.current++;
                    }
                    break;
            }
        }
    };
    
    this.GetMetaph = function() {
        return this.metaph;
    };
    
    this.GetAlternateMetaph = function() {
        return this.altMetaph;
    };
    
    // Helper methods
    this.charAt = function(index) {
        if (index < 0 || index >= this.length) return '';
        return this.word.charAt(index);
    };
    
    this.isVowel = function(ch) {
        return this.vowels.indexOf(ch) !== -1;
    };
    
    this.skipSilentStart = function() {
        var pos = 0;
        // Skip initial silent letters like GN, KN, PN, WR, PS
        if (this.length > 1) {
            var first = this.charAt(0);
            var second = this.charAt(1);
            if ((first === 'G' || first === 'K' || first === 'P') && second === 'N') pos = 1;
            else if (first === 'W' && second === 'R') pos = 1;
            else if (first === 'P' && second === 'S') pos = 1;
        }
        return pos;
    };
    
    this.addMetaph = function(sound) {
        this.metaph += sound;
        this.altMetaph += sound;
    };
    
    // Simplified encoding methods
    this.encodeB = function() {
        this.addMetaph('P');
        if (this.charAt(this.current + 1) === 'B') this.current += 2;
        else this.current++;
    };
    
    this.encodeC = function() {
        if (this.charAt(this.current + 1) === 'H') {
            this.addMetaph('X');
            this.current += 2;
        } else if (this.charAt(this.current + 1) === 'K') {
            this.addMetaph('K');
            this.current += 2;
        } else {
            this.addMetaph('K');
            this.current++;
        }
    };
    
    this.encodeD = function() {
        if (this.charAt(this.current + 1) === 'G') {
            this.addMetaph('J');
            this.current += 2;
        } else {
            this.addMetaph('T');
            this.current++;
        }
    };
    
    this.encodeF = function() {
        this.addMetaph('F');
        if (this.charAt(this.current + 1) === 'F') this.current += 2;
        else this.current++;
    };
    
    this.encodeG = function() {
        if (this.charAt(this.current + 1) === 'H') {
            this.addMetaph('K');
            this.current += 2;
        } else {
            this.addMetaph('K');
            this.current++;
        }
    };
    
    this.encodeH = function() {
        if (this.current === 0 || this.isVowel(this.charAt(this.current - 1))) {
            if (this.isVowel(this.charAt(this.current + 1))) {
                this.addMetaph('H');
            }
        }
        this.current++;
    };
    
    this.encodeJ = function() {
        this.addMetaph('J');
        this.current++;
    };
    
    this.encodeK = function() {
        this.addMetaph('K');
        if (this.charAt(this.current + 1) === 'K') this.current += 2;
        else this.current++;
    };
    
    this.encodeL = function() {
        this.addMetaph('L');
        if (this.charAt(this.current + 1) === 'L') this.current += 2;
        else this.current++;
    };
    
    this.encodeM = function() {
        this.addMetaph('M');
        if (this.charAt(this.current + 1) === 'M') this.current += 2;
        else this.current++;
    };
    
    this.encodeN = function() {
        this.addMetaph('N');
        if (this.charAt(this.current + 1) === 'N') this.current += 2;
        else this.current++;
    };
    
    this.encodeP = function() {
        if (this.charAt(this.current + 1) === 'H') {
            this.addMetaph('F');
            this.current += 2;
        } else {
            this.addMetaph('P');
            if (this.charAt(this.current + 1) === 'P') this.current += 2;
            else this.current++;
        }
    };
    
    this.encodeQ = function() {
        this.addMetaph('K');
        if (this.charAt(this.current + 1) === 'U') this.current += 2;
        else this.current++;
    };
    
    this.encodeR = function() {
        this.addMetaph('R');
        if (this.charAt(this.current + 1) === 'R') this.current += 2;
        else this.current++;
    };
    
    this.encodeS = function() {
        if (this.charAt(this.current + 1) === 'H') {
            this.addMetaph('X');
            this.current += 2;
        } else {
            this.addMetaph('S');
            if (this.charAt(this.current + 1) === 'S') this.current += 2;
            else this.current++;
        }
    };
    
    this.encodeT = function() {
        if (this.charAt(this.current + 1) === 'H') {
            this.addMetaph('0');
            this.current += 2;
        } else {
            this.addMetaph('T');
            if (this.charAt(this.current + 1) === 'T') this.current += 2;
            else this.current++;
        }
    };
    
    this.encodeV = function() {
        this.addMetaph('F');
        if (this.charAt(this.current + 1) === 'V') this.current += 2;
        else this.current++;
    };
    
    this.encodeW = function() {
        if (this.isVowel(this.charAt(this.current + 1))) {
            this.addMetaph('W');
        }
        this.current++;
    };
    
    this.encodeX = function() {
        this.addMetaph('KS');
        this.current++;
    };
    
    this.encodeY = function() {
        if (this.isVowel(this.charAt(this.current + 1))) {
            this.addMetaph('Y');
        }
        this.current++;
    };
    
    this.encodeZ = function() {
        this.addMetaph('S');
        if (this.charAt(this.current + 1) === 'Z') this.current += 2;
        else this.current++;
    };
    
    this.encodeVowel = function() {
        if (this.current === 0) {
            this.addMetaph(this.charAt(this.current));
        }
        this.current++;
    };
}

// Export for Node.js
if (typeof module !== 'undefined' && module.exports) {
    module.exports = Metaphone3;
}
