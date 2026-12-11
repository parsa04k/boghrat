CREATE TABLE rooms(id INTEGER PRIMARY KEY,code TEXT UNIQUE,team TEXT,status TEXT DEFAULT 'waiting',round INTEGER DEFAULT 1,config TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE players(room_id INTEGER REFERENCES rooms(id),role INTEGER CHECK(role BETWEEN 0 AND 3),name TEXT,token TEXT UNIQUE,PRIMARY KEY(room_id,role));
CREATE TABLE periods(room_id INTEGER REFERENCES rooms(id),round INTEGER,base INTEGER,news TEXT,event TEXT,PRIMARY KEY(room_id,round));
CREATE TABLE decisions(room_id INTEGER,round INTEGER,role INTEGER,qty INTEGER,at TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(room_id,round,role));
CREATE TABLE cards(room_id INTEGER,round INTEGER,role INTEGER,card TEXT,val INTEGER,PRIMARY KEY(room_id,role,card),UNIQUE(room_id,round,role));
CREATE TABLE results(room_id INTEGER,round INTEGER,role INTEGER,inc INTEGER,qty INTEGER,inv INTEGER,back INTEGER,hold REAL,short REAL,PRIMARY KEY(room_id,round,role));
CREATE TABLE log(room_id INTEGER,msg TEXT,at TEXT DEFAULT CURRENT_TIMESTAMP);
