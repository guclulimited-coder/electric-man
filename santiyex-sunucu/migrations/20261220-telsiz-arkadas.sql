
-- Telsiz arkadaşları: eklemeli geçiş; eski kanal ve hesap kayıtlarını değiştirmez.
CREATE TABLE IF NOT EXISTS telsiz_nabiz (kid TEXT PRIMARY KEY, son INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS telsiz_bilet (bilet TEXT PRIMARY KEY, kid TEXT NOT NULL, kanal TEXT NOT NULL, bitis INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS telsiz_bilet_bitis ON telsiz_bilet(bitis);
CREATE TABLE IF NOT EXISTS telsiz_uye (kanal TEXT NOT NULL, kid TEXT NOT NULL, katilma INTEGER NOT NULL, PRIMARY KEY(kanal,kid));
