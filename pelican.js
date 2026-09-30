/**
 * ==============================================================================
 * 1. CONFIGURATION & INITIALISATION GLOBALE
 * ==============================================================================
 */
const PELICAN_VERSION_APP = "PELICAN-UNIFIED-V1";
const GITHUB_BASE_URL = "https://raw.githubusercontent.com/lebob18-ux/MIGNATURE_K1/main/";
const SUPABASE_URL = "https://thbqkeugjvsxbryfnzuo.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_2-Ij-nrTPeK6rB-kSD-QTg_b42zNakq";

if (typeof window.supabaseClient === 'undefined') {
    window.supabaseClient = window.supabaseClientAuth || null;
    if (!window.supabaseClient && typeof supabase !== 'undefined' && typeof supabase.createClient === 'function') {
        window.supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
    if (!window.supabaseClient) {
        console.warn("⚠️ Le client Supabase n'est pas encore disponible.");
    }
}

let cataloguePlanGlobal = [];
let stockGlobal = [];
let articleCourant = null;
let contexteMouvement = null;
let dernierSiteSaisi = '';
let dernierBatimentSaisi = '';

/**
 * ==============================================================================
 * 2. GESTION DE L'ACCÈS / INSCRIPTION (Supabase - app_bob)
 * ==============================================================================
 */
async function initialiserAcces() {
    const emailLocal = localStorage.getItem('pelican_user_email');
    const overlay = document.getElementById('auth-overlay');

    if (emailLocal) {
        const valide = await verifierValidationEmail(emailLocal);
        if (valide) {
            overlay.style.display = 'none';
            return;
        }
        overlay.style.display = 'flex';
        document.getElementById('form-demande').style.display = 'none';
        document.getElementById('attente-validation').style.display = 'block';
        document.getElementById('auth-message').textContent = 'Votre accès à STOCK_LUC est en attente de validation.';
        return;
    }

    overlay.style.display = 'flex';
    document.getElementById('form-demande').style.display = 'block';
    document.getElementById('attente-validation').style.display = 'none';
}

async function verifierValidationEmail(email) {
    if (!window.supabaseClient) return false;
    
    const { data, error } = await window.supabaseClient
        .from('app_bob')
        .select('stock_luc')
        .eq('email', email);

    if (error || !data || data.length === 0) return false;
    
    return data[0].stock_luc === true;
}

async function envoyerDemandeAcces() {
    const prenom = document.getElementById('req-prenom').value.trim();
    const nom = document.getElementById('req-nom').value.trim();
    const email = document.getElementById('req-email').value.trim();

    if (!prenom || !nom || !email) {
        alert('Veuillez remplir tous les champs.');
        return;
    }
    if (!window.supabaseClient) {
        alert('Connexion Supabase non disponible.');
        return;
    }

    const { data: existantList } = await window.supabaseClient
        .from('app_bob')
        .select('id, stock_luc')
        .eq('email', email);

    const existant = (existantList && existantList.length > 0) ? existantList[0] : null;

    if (existant) {
        localStorage.setItem('pelican_user_email', email);
        if (existant.stock_luc) {
            document.getElementById('auth-overlay').style.display = 'none';
            return;
        }
        document.getElementById('form-demande').style.display = 'none';
        document.getElementById('attente-validation').style.display = 'block';
        document.getElementById('auth-message').textContent = 'Votre e-mail existe déjà, en attente de validation de l\'accès.';
        return;
    }

    const { error } = await window.supabaseClient
        .from('app_bob')
        .insert([{ prenom, nom, email, stock_luc: false }]);

    if (error) {
        alert('Erreur lors de l\'envoi de la demande : ' + error.message);
        return;
    }

    localStorage.setItem('pelican_user_email', email);
    document.getElementById('form-demande').style.display = 'none';
    document.getElementById('attente-validation').style.display = 'block';
    document.getElementById('auth-message').textContent = 'Demande envoyée ! En attente de validation par l\'administrateur.';
}

async function verifierAcces() {
    const email = localStorage.getItem('pelican_user_email');
    if (!email) return;
    const valide = await verifierValidationEmail(email);
    if (valide) {
        document.getElementById('auth-overlay').style.display = 'none';
    } else {
        alert('Accès non validé pour STOCK_LUC.');
    }
}

/**
 * ==============================================================================
 * 3. FONCTIONS UTILITAIRES & INTERFACE (Loader / Reset)
 * ==============================================================================
 */
function masquerLoader() {
    let loader = document.getElementById('loaderGlobal');
    if (loader) {
        loader.style.opacity = '0';
        loader.style.transition = 'opacity 0.3s ease';
        setTimeout(() => loader.remove(), 300);
    }
}

function mettreAJourProgression(pourcentage) {
    let barre = document.getElementById('barreProgression');
    if (barre) {
        barre.style.width = pourcentage + '%';
    }
}

function reinitialiserFicheEtSaisies() {
    articleCourant = null;
    let resDiv = document.getElementById('resultat');
    if (resDiv) resDiv.style.display = 'none';

    let img = document.getElementById('imgPiece');
    if (img) img.src = '';

    let resPlan = document.getElementById('resPlan');
    if (resPlan) resPlan.textContent = '-';
    let resRep = document.getElementById('resRep');
    if (resRep) resRep.textContent = '-';
    let resIntitule = document.getElementById('resIntitule');
    if (resIntitule) resIntitule.textContent = '-';
    let divStock = document.getElementById('infoStockActuel');
    if (divStock) divStock.innerHTML = '';
    let conteneurComposants = document.getElementById('resSymbole');
    if (conteneurComposants) conteneurComposants.innerHTML = '';
}


/**
 * ==============================================================================
 * 4. CHARGEMENT DES DONNÉES (Catalogue Supabase catalogue_plan & Stock Supabase stock_K1)
 * ==============================================================================
 */
async function chargerCatalogueSupabase() {
    if (!window.supabaseClient) return [];
    const taille = 1000; // Supabase limite à 1000 lignes par requête
    let tout = [];
    for (let debut = 0; ; debut += taille) {
        const { data, error } = await window.supabaseClient
            .from('catalogue_plan')
            .select('pelican, plan, rep, intitule, symbole, quantite, designation')
            .order('id')
            .range(debut, debut + taille - 1);
        if (error) {
            console.warn("⚠️ Impossible de charger catalogue_plan :", error.message);
            break;
        }
        tout = tout.concat(data);
        if (data.length < taille) break;
    }
    return tout.map(r => {
        let rep = String(r.rep || "").trim();
        return {
            pelican: r.pelican || "",
            plan: String(r.plan || "").trim(),
            rep: (rep === "" || rep === "******") ? "000000" : rep,
            intitule: r.intitule || "",
            symbole: String(r.symbole || "").trim(),
            quantite: r.quantite || 1,
            designation: r.designation || ""
        };
    });
}

window.addEventListener('DOMContentLoaded', () => {
    const fallbackLoader = setTimeout(masquerLoader, 3000);

    initialiserAcces();

    console.log(`%c[PELICAN MODE] : ${PELICAN_VERSION_APP}`, "background: #0056b3; color: white; padding: 4px; font-size: 14px; font-weight: bold;");

    ['inputPlan', 'stockSite', 'stockBatiment', 'stockRang', 'stockQuantite'].forEach(id => {
        let el = document.getElementById(id);
        if (el) {
            el.addEventListener('focus', function() { this.select(); });
        }
    });

    mettreAJourProgression(40);

    Promise.all([
        chargerCatalogueSupabase(),
        window.supabaseClient ? window.supabaseClient.from('stock_K1').select('*').then(res => res.data || []) : Promise.resolve([])
    ]).then(([planData, stockSupabase]) => {
        cataloguePlanGlobal = planData || [];
        stockGlobal = stockSupabase || [];
        mettreAJourProgression(100);
    }).finally(() => {
        clearTimeout(fallbackLoader);
        setTimeout(masquerLoader, 200);
    });

    document.getElementById('inputPlan')?.addEventListener('input', () => {
        reinitialiserFicheEtSaisies();
        afficherSuggestionsPelican();
    });
});


/**
 * ==============================================================================
 * 5. MOTEUR DE RECHERCHE & AFFICHAGE DE LA FICHE ARTICLE
 * ==============================================================================
 */
function afficherSuggestionsPelican() {
    let container = document.getElementById('listePlanResultats');
    if (!container) return;
    container.innerHTML = '';
    let recherchePlan = document.getElementById('inputPlan').value.toLowerCase().trim();
    if (!recherchePlan) return;

    let matches = cataloguePlanGlobal.filter(item => {
        let p = String(item.plan || "").toLowerCase().trim().replace(/^0+/, '');
        let r = String(item.rep || "").toLowerCase().trim();
        let i = String(item.intitule || "").toLowerCase().trim();
        let query = recherchePlan.replace(/^0+/, '');
        return p.includes(query) || r.includes(query) || i.includes(query);
    });

    let resultatsUniques = [...new Map(matches.map(item => [item.plan + "_" + item.rep, item])).values()].slice(0, 10);
    if (resultatsUniques.length === 0) {
        container.innerHTML = '<div style="padding: 10px; color: #777; font-size: 13px; background: white; border: 1px solid #ddd; border-radius: 4px;">Aucun résultat Pelican</div>';
        return;
    }

    let wrapper = document.createElement('div');
    wrapper.style.cssText = "background: white; border: 1px solid #ccc; border-radius: 4px; max-height: 280px; overflow-y: auto; position: absolute; z-index: 1000; left: 0; right: 0; box-shadow: 0 4px 8px rgba(0,0,0,0.15);";

    resultatsUniques.forEach(article => {
        let div = document.createElement('div');
        div.style.cssText = "padding: 10px; border-bottom: 1px solid #eee; cursor: pointer; font-size: 14px;";
        div.innerHTML = `<strong>Plan : ${article.plan}</strong> | Rep : ${article.rep === "000000" ? "Sans repère" : article.rep}<br><small style="color: #555;">${article.intitule}</small>`;
        div.addEventListener('click', () => {
            document.getElementById('inputPlan').value = article.plan;
            container.innerHTML = '';
            afficherFichePelican(article);
        });
        wrapper.appendChild(div);
    });
    container.appendChild(wrapper);
}

function afficherFichePelican(article) {
    articleCourant = article;
    document.getElementById('resPlan').textContent = article.plan || '-';
    document.getElementById('resRep').textContent = article.rep === "000000" ? "Sans repère" : (article.rep || '-');
    document.getElementById('resIntitule').textContent = article.intitule || '-';

    let plan6 = String(article.plan).trim().padStart(6, '0');
    let cheminImage = `${plan6}.jpg`;

    let img = document.getElementById('imgPiece');
    let imageParDefaut = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22320%22 height=%22200%22%3E%3Crect width=%22320%22 height=%22200%22 fill=%22%23eee%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22 font-size=%2214%22 fill=%22%23aaa%22%3ELoading...%3C/text%3E%3C/svg%3E';

    if (img) {
        img.src = imageParDefaut;
        img.onerror = () => {
            if (window.supabaseClient) {
                window.supabaseClient.storage.from('MIGNATURE_K1').createSignedUrl('manquante.jpg', 60)
                    .then(({ data }) => { if (data) img.src = data.signedUrl; });
            }
        };
    }

    if (window.supabaseClient) {
        window.supabaseClient.storage.from('MIGNATURE_K1').createSignedUrl(cheminImage, 60)
            .then(({ data, error }) => {
                let elImg = document.getElementById('imgPiece');
                if (elImg && data && !error) {
                    elImg.src = data.signedUrl;
                } else if (elImg) {
                    elImg.onerror();
                }
            })
            .catch(() => {
                let elImg = document.getElementById('imgPiece');
                if (elImg) elImg.onerror();
            });
    }

    let existantsPlanRep = stockGlobal.filter(item =>
        String(item.plan || "").trim() === String(article.plan || "").trim() &&
        String(item.rep || "").trim() === String(article.rep || "").trim() &&
        (!item.symbole || item.symbole === "" || item.symbole === "0")
    );

    let divStock = document.getElementById('infoStockActuel');
    divStock.style.display = 'block';

    let htmlStock = `<div style="background: #f8f9fa; border: 1px solid #ccc; padding: 10px; border-radius: 6px;">`;
    htmlStock += `<div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                    <strong style="font-size: 13px; color: #0056b3;">📦 Emplacements Stock Ensemble :</strong>
                    <button type="button" onclick="ouvrirModalPlanRep(null)" style="background: #28a745; color: white; border: none; padding: 4px 8px; border-radius: 4px; font-size: 12px; cursor: pointer;">➕ Ajouter Stock</button>
                  </div>`;

    if (existantsPlanRep.length > 0) {
        existantsPlanRep.forEach(ex => {
            let exStr = JSON.stringify(ex).replace(/"/g, '&quot;');
            htmlStock += `<div onclick="ouvrirModalPlanRep(${exStr})" style="cursor: pointer; background: #d4edda; border: 1px solid #c3e6cb; padding: 6px; border-radius: 4px; font-size: 12px; margin-top: 4px; display: flex; justify-content: space-between; align-items: center;">
                <div>📍 Site: <b>${ex.site}</b> | Bât: <b>${ex.batiment}</b> | Rang: <b>${ex.rang}</b></div>
                <div style="background: #28a745; color: white; padding: 2px 6px; border-radius: 3px; font-weight: bold;">Qte: ${ex.quantite}</div>
            </div>`;
        });
    } else {
        htmlStock += `<div style="font-size: 12px; color: #856404; font-style: italic;">Aucun stock enregistré. Cliquez sur "Ajouter Stock".</div>`;
    }
    htmlStock += `</div>`;
    divStock.innerHTML = htmlStock;

    let conteneurComposants = document.getElementById('resSymbole');
    conteneurComposants.innerHTML = '';

    let boutonToggle = document.createElement('button');
    boutonToggle.style.cssText = "width: 100%; background-color: #6c757d; color: white; border: none; padding: 10px; font-size: 13px; border-radius: 4px; cursor: pointer; font-weight: bold;";
    boutonToggle.innerHTML = "🔍 Afficher la composition éclatée (SY) & stocks";

    let contenuEclate = document.createElement('div');
    contenuEclate.style.cssText = "display: none; margin-top: 10px; border-top: 1px dashed #ccc; padding-top: 10px;";

    let composantsPlan = cataloguePlanGlobal.filter(item => {
        let matchPlan = String(item.plan || "").trim() === String(article.plan || "").trim();
        let matchRep = article.rep ? (String(item.rep || "").trim() === String(article.rep || "").trim()) : true;
        let estEnsembleComplet = String(item.symbole || "").trim() === "" || String(item.symbole || "").trim() === "0";
        return matchPlan && matchRep && !estEnsembleComplet;
    });

    if (composantsPlan.length === 0) {
        contenuEclate.innerHTML = '<div style="font-size: 13px; color: #666; font-style: italic;">Aucun sous-symbole éclaté.</div>';
    } else {
        composantsPlan.forEach(c => {
            let stockSy = stockGlobal.filter(s =>
                String(s.plan || "").trim() === String(c.plan || "").trim() &&
                String(s.symbole || "").trim().toLowerCase() === String(c.symbole || "").trim().toLowerCase() &&
                String(s.symbole || "").trim() !== "" &&
                String(s.symbole || "").trim() !== "0"
            );

            let row = document.createElement('div');
            row.style.cssText = "background: #fff; border: 1px solid #ced4da; padding: 8px; border-radius: 6px; margin-bottom: 8px;";

            let intituleSy = c.designation || "Sans intitulé";
            let cStr = JSON.stringify(c).replace(/"/g, '&quot;');
            let imgId = `img_sy_${c.symbole}_${Math.random().toString(36).substr(2, 5)}`;

            let htmlSy = `<div style="display: flex; gap: 8px; align-items: center;">
                <img id="${imgId}" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2260%22 height=%2245%22%3E%3Crect width=%2260%22 height=%2245%22 fill=%22%23eee%22/%3E%3Ctext x=%2250%25%22 y=%2255%25%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22 font-size=%229%22 fill=%22%23999%22%3ELoading...%3C/text%3E%3C/svg%3E" style="width: 80px; height: 60px; object-fit: contain; border: 1px solid #ccc; background: #fff;">
                <div style="flex-grow: 1; font-size: 12px;">
                    <strong style="color: #0056b3;">N° SY : ${c.symbole}</strong> | Plan : <b>${c.plan}</b> | Requis : <b>${c.quantite}</b><br>
                    <span style="color: #222; font-weight: 600;">Intitulé : ${intituleSy}</span>
                </div>
            </div>`;

            if (stockSy.length > 0) {
                htmlSy += `<div style="margin-top: 6px; border-top: 1px solid #eee; padding-top: 4px;">`;
                stockSy.forEach(st => {
                    let stStr = JSON.stringify(st).replace(/"/g, '&quot;');
                    htmlSy += `<div style="background: #d4edda; border: 1px solid #c3e6cb; padding: 5px; border-radius: 4px; font-size: 11px; margin-top: 3px; display: flex; justify-content: space-between; align-items: center;">
                        <span>📍 <b>${st.site}</b> / ${st.batiment} / ${st.rang} (<b>Stock: ${st.quantite}</b>)</span>
                        <button type="button" onclick="ouvrirModalSortieSy(${cStr}, ${stStr})" style="background: #dc3545; color: white; border: none; padding: 2px 6px; border-radius: 3px; font-weight: bold; cursor: pointer;">➖ Sortie</button>
                    </div>`;
                });
                htmlSy += `</div>`;
            } else {
                htmlSy += `<div style="margin-top: 6px; font-size: 11px; color: #856404; background: #fff3cd; padding: 4px; border-radius: 4px;">⚠️ Aucun stock pour ce composant SY</div>`;
            }
            row.innerHTML = htmlSy;
            contenuEclate.appendChild(row);

            if (window.supabaseClient) {
                window.supabaseClient.storage.from('MIGNATURE_K1').createSignedUrl(`${c.symbole}.jpg`, 60)
                    .then(({ data, error }) => {
                        let elImg = document.getElementById(imgId);
                        if (elImg && data && !error) {
                            elImg.src = data.signedUrl;
                        } else if (elImg) {
                            window.supabaseClient.storage.from('MIGNATURE_K1').createSignedUrl('manquante.jpg', 60)
                                .then(({ data: fallbackData }) => {
                                    if (fallbackData) elImg.src = fallbackData.signedUrl;
                                });
                        }
                    })
                    .catch(() => {
                        let elImg = document.getElementById(imgId);
                        if (elImg) {
                            window.supabaseClient.storage.from('MIGNATURE_K1').createSignedUrl('manquante.jpg', 60)
                                .then(({ data: fallbackData }) => {
                                    if (fallbackData) elImg.src = fallbackData.signedUrl;
                                });
                        }
                    });
            }
        });
    }

    boutonToggle.addEventListener('click', () => {
        let isOpen = contenuEclate.style.display === 'block';
        contenuEclate.style.display = isOpen ? 'none' : 'block';
        boutonToggle.innerHTML = isOpen ? "🔍 Afficher la composition éclatée (SY) & stocks" : "🔍 Masquer la composition éclatée (SY)";
    });

    conteneurComposants.appendChild(boutonToggle);
    conteneurComposants.appendChild(contenuEclate);
    document.getElementById('resultat').style.display = 'block';
}

/**
 * ==============================================================================
 * 6. GESTION DES MODALES DE MOUVEMENT DE STOCK (SUPABASE + USER EMAIL)
 * ==============================================================================
 */
function ouvrirModalPlanRep(existant) {
    contexteMouvement = { type: 'PLAN_REP', donnees: existant };
    document.getElementById('modalTitre').textContent = existant ? "Modifier stock Ensemble" : "Ajouter stock Ensemble";
    document.getElementById('modalSousTitre').textContent = `Plan : ${articleCourant.plan} | Rep : ${articleCourant.rep}`;
    document.getElementById('divTypeMvt').style.display = 'block';

    document.getElementById('mouvementType').value = 'ENTREE';
    document.getElementById('stockSite').value = existant ? existant.site : (dernierSiteSaisi || '');
    document.getElementById('stockBatiment').value = existant ? existant.batiment : (dernierBatimentSaisi || '');
    document.getElementById('stockRang').value = existant ? existant.rang : '';
    document.getElementById('stockQuantite').value = '1';

    document.getElementById('modalOverlay').style.display = 'flex';
}

function ouvrirModalAjoutSy(composant) {
    contexteMouvement = { type: 'SY_AJOUT', composant: composant };
    document.getElementById('modalTitre').textContent = `Ajouter stock Composant SY : ${composant.symbole}`;
    document.getElementById('modalSousTitre').textContent = `Plan : ${composant.plan} | Intitulé : ${composant.designation || '-'}`;
    document.getElementById('divTypeMvt').style.display = 'none';

    document.getElementById('stockSite').value = dernierSiteSaisi || '';
    document.getElementById('stockBatiment').value = dernierBatimentSaisi || '';
    document.getElementById('stockRang').value = '';
    document.getElementById('stockQuantite').value = '1';

    document.getElementById('modalOverlay').style.display = 'flex';
}

function ouvrirModalSortieSy(composant, stockItem) {
    contexteMouvement = { type: 'SY_SORTIE', composant: composant, stockItem: stockItem };
    document.getElementById('modalTitre').textContent = `Sortie Composant SY : ${composant.symbole}`;
    document.getElementById('modalSousTitre').textContent = `Emplacement : ${stockItem.site} / ${stockItem.batiment} / ${stockItem.rang} (Dispo: ${stockItem.quantite})`;
    document.getElementById('divTypeMvt').style.display = 'none';

    document.getElementById('stockSite').value = stockItem.site;
    document.getElementById('stockBatiment').value = stockItem.batiment;
    document.getElementById('stockRang').value = stockItem.rang;
    document.getElementById('stockQuantite').value = '1';

    document.getElementById('modalOverlay').style.display = 'flex';
}

function fermerModal() {
    document.getElementById('modalOverlay').style.display = 'none';
    contexteMouvement = null;
}

async function validerMouvementStock() {
    if (!contexteMouvement || !articleCourant || !window.supabaseClient) return;

    let qte = parseInt(document.getElementById('stockQuantite').value) || 0;
    if (qte <= 0) { alert("Quantité invalide"); return; }

    let site = document.getElementById('stockSite').value.trim();
    let batiment = document.getElementById('stockBatiment').value.trim();
    let rang = document.getElementById('stockRang').value.trim();

    if (!site || !batiment || !rang) { alert("Remplissez tous les champs d'emplacement."); return; }

    dernierSiteSaisi = site;
    dernierBatimentSaisi = batiment;

    let currentUserEmail = localStorage.getItem('pelican_user_email') || 'inconnu';

    if (contexteMouvement.type === 'PLAN_REP') {
        let typeMvt = document.getElementById('mouvementType').value;

        let index = stockGlobal.findIndex(item =>
            String(item.plan || "").trim() === String(articleCourant.plan || "").trim() &&
            String(item.rep || "").trim() === String(articleCourant.rep || "").trim() &&
            (!item.symbole || item.symbole === "" || item.symbole === "0") &&
            String(item.site || "").toLowerCase() === site.toLowerCase() &&
            String(item.batiment || "").toLowerCase() === batiment.toLowerCase() &&
            String(item.rang || "").toLowerCase() === rang.toLowerCase()
        );

        let nouvelleQte = qte;
        if (typeMvt === 'ENTREE') {
            if (index !== -1) {
                nouvelleQte = (parseInt(stockGlobal[index].quantite) || 0) + qte;
            }
        } else {
            if (index === -1 || (parseInt(stockGlobal[index].quantite) || 0) < qte) { 
                alert("Stock insuffisant ou emplacement introuvable."); 
                return; 
            }
            nouvelleQte = (parseInt(stockGlobal[index].quantite) || 0) - qte;
        }

        if (index !== -1) {
            let rowId = stockGlobal[index].id;
            if (nouvelleQte <= 0) {
                let { error } = await window.supabaseClient.from('stock_K1').delete().eq('id', rowId);
                if (error) { alert("Erreur Supabase : " + error.message); return; }
                stockGlobal.splice(index, 1);
            } else {
                let { error } = await window.supabaseClient
                    .from('stock_K1')
                    .update({ quantite: nouvelleQte, user_email: currentUserEmail })
                    .eq('id', rowId);
                if (error) { alert("Erreur Supabase : " + error.message); return; }
                stockGlobal[index].quantite = nouvelleQte;
                stockGlobal[index].user_email = currentUserEmail;
            }
        } else {
            let nouvelObjet = { 
                plan: articleCourant.plan, 
                rep: articleCourant.rep, 
                symbole: "", 
                intitule: articleCourant.intitule, 
                site, 
                batiment, 
                rang, 
                quantite: qte,
                user_email: currentUserEmail
            };
            let { data, error } = await window.supabaseClient
                .from('stock_K1')
                .insert([nouvelObjet])
                .select();

            if (error) { alert("Erreur Supabase : " + error.message); return; }
            if (data && data.length > 0) stockGlobal.push(data[0]);
        }

    } else if (contexteMouvement.type === 'SY_AJOUT') {
        let comp = contexteMouvement.composant;

        let index = stockGlobal.findIndex(item =>
            String(item.plan || "").trim() === String(comp.plan || "").trim() &&
            String(item.symbole || "").trim().toLowerCase() === String(comp.symbole || "").trim().toLowerCase() &&
            String(item.site || "").toLowerCase() === site.toLowerCase() &&
            String(item.batiment || "").toLowerCase() === batiment.toLowerCase() &&
            String(item.rang || "").toLowerCase() === rang.toLowerCase()
        );

        if (index !== -1) {
            let nouvelleQte = (parseInt(stockGlobal[index].quantite) || 0) + qte;
            let rowId = stockGlobal[index].id;
            
            let { error } = await window.supabaseClient
                .from('stock_K1')
                .update({ quantite: nouvelleQte, user_email: currentUserEmail })
                .eq('id', rowId);

            if (error) { alert("Erreur Supabase (Update SY) : " + error.message); return; }
            stockGlobal[index].quantite = nouvelleQte;
            stockGlobal[index].user_email = currentUserEmail;
        } else {
            let nouvelObjet = {
                plan: comp.plan,
                rep: articleCourant.rep || "000000",
                symbole: comp.symbole,
                intitule: comp.designation || articleCourant.intitule,
                site: site,
                batiment: batiment,
                rang: rang,
                quantite: qte,
                user_email: currentUserEmail
            };

            let { data, error } = await window.supabaseClient
                .from('stock_K1')
                .insert([nouvelObjet])
                .select();

            if (error) { alert("Erreur Supabase (Insert SY) : " + error.message); return; }
            if (data && data.length > 0) {
                stockGlobal.push(data[0]);
            }
        }

    } else if (contexteMouvement.type === 'SY_SORTIE') {
        let comp = contexteMouvement.composant;
        let stItem = contexteMouvement.stockItem;

        let index = stockGlobal.findIndex(item =>
            String(item.plan || "").trim() === String(comp.plan || "").trim() &&
            String(item.symbole || "").trim().toLowerCase() === String(comp.symbole || "").trim().toLowerCase() &&
            String(item.site || "").toLowerCase() === String(stItem.site || "").toLowerCase() &&
            String(item.batiment || "").toLowerCase() === String(stItem.batiment || "").toLowerCase() &&
            String(item.rang || "").toLowerCase() === String(stItem.rang || "").toLowerCase()
        );

        if (index === -1 || (parseInt(stockGlobal[index].quantite) || 0) < qte) { 
            alert("Stock insuffisant pour ce composant SY !"); 
            return; 
        }

        let nouvelleQte = (parseInt(stockGlobal[index].quantite) || 0) - qte;
        let rowId = stockGlobal[index].id;

        if (nouvelleQte <= 0) {
            let { error } = await window.supabaseClient.from('stock_K1').delete().eq('id', rowId);
            if (error) { alert("Erreur Supabase (Delete SY) : " + error.message); return; }
            stockGlobal.splice(index, 1);
        } else {
            let { error } = await window.supabaseClient
                .from('stock_K1')
                .update({ quantite: nouvelleQte, user_email: currentUserEmail })
                .eq('id', rowId);
            if (error) { alert("Erreur Supabase (Update Sortie SY) : " + error.message); return; }
            stockGlobal[index].quantite = nouvelleQte;
            stockGlobal[index].user_email = currentUserEmail;
        }
    }

    fermerModal();

    let planRecherche = articleCourant.plan;
    let articleRecherche = {...articleCourant};

    let inputPlan = document.getElementById('inputPlan');
    if (inputPlan) inputPlan.value = planRecherche;
    
    afficherFichePelican(articleRecherche);

    alert("✅ Mouvement enregistré et synchronisé dans Supabase avec succès !");
}


/**
 * ==============================================================================
 * 7. ACTIONS DIVERSES (Impression, etc.)
 * ==============================================================================
 */
function imprimerFichePelican() {
    window.print();
}

/**
 * ==============================================================================
 * 8. CRÉATION D'UN SYMBOLE SY (table catalogue_plan)
 * ==============================================================================
 */
function creerLigneCreationSy(valeur) {
    let div = document.createElement('div');
    div.style.cssText = "padding: 10px; cursor: pointer; font-size: 14px; background: #e8f5e9; color: #1b5e20; font-weight: bold; border-top: 1px solid #c3e6cb;";
    div.textContent = `➕ Créer le symbole « ${valeur} »`;
    div.addEventListener('click', () => ouvrirModalCreationSy(valeur));
    return div;
}

function ouvrirModalCreationSy(valeurInitiale) {
    let overlay = document.getElementById('modalCreationSy');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'modalCreationSy';
        overlay.style.cssText = "display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); justify-content: center; align-items: center; z-index: 99999;";
        const champ = "width: 100%; padding: 8px; font-size: 13px; border: 1px solid #ccc; border-radius: 4px; box-sizing: border-box;";
        const label = "font-size: 12px; font-weight: bold; display: block; margin-bottom: 3px;";
        overlay.innerHTML = `
            <div style="background: white; padding: 20px; border-radius: 8px; width: 90%; max-width: 400px; max-height: 90%; overflow-y: auto; box-shadow: 0 4px 10px rgba(0,0,0,0.2);">
                <h3 style="margin-top: 0; color: #0056b3; font-size: 16px;">➕ Créer un symbole SY</h3>
                <div style="margin-bottom: 10px;">
                    <label style="${label}">N° SY (obligatoire) :</label>
                    <input type="text" id="newSySymbole" style="${champ}">
                </div>
                <div style="margin-bottom: 10px;">
                    <label style="${label}">Désignation (obligatoire) :</label>
                    <input type="text" id="newSyDesignation" style="${champ}">
                </div>
                <div style="margin-bottom: 10px;">
                    <label style="${label}">Plan (facultatif) :</label>
                    <input type="text" id="newSyPlan" inputmode="numeric" style="${champ}">
                </div>
                <div style="margin-bottom: 10px;">
                    <label style="${label}">Repère (000000 si aucun) :</label>
                    <input type="text" id="newSyRep" value="000000" style="${champ}">
                </div>
                <div style="margin-bottom: 15px;">
                    <label style="${label}">Quantité requise :</label>
                    <input type="number" id="newSyQuantite" value="1" min="1" inputmode="numeric" style="${champ}">
                </div>
                <div style="display: flex; gap: 10px;">
                    <button type="button" onclick="validerCreationSy()" style="background: #28a745; color: white; border: none; padding: 10px; border-radius: 4px; font-size: 13px; cursor: pointer; flex: 1; font-weight: bold;">Créer</button>
                    <button type="button" onclick="fermerModalCreationSy()" style="background: #6c757d; color: white; border: none; padding: 10px; border-radius: 4px; font-size: 13px; cursor: pointer; flex: 1;">Annuler</button>
                </div>
            </div>`;
        document.body.appendChild(overlay);
    }
    document.getElementById('newSySymbole').value = valeurInitiale || '';
    document.getElementById('newSyDesignation').value = '';
    document.getElementById('newSyPlan').value = '';
    document.getElementById('newSyRep').value = '000000';
    document.getElementById('newSyQuantite').value = '1';
    overlay.style.display = 'flex';
}

function fermerModalCreationSy() {
    let overlay = document.getElementById('modalCreationSy');
    if (overlay) overlay.style.display = 'none';
}

async function validerCreationSy() {
    if (!window.supabaseClient) { alert("Connexion Supabase non disponible."); return; }

    let symbole = document.getElementById('newSySymbole').value.trim();
    let designation = document.getElementById('newSyDesignation').value.trim();
    let plan = document.getElementById('newSyPlan').value.trim();
    let rep = document.getElementById('newSyRep').value.trim() || "000000";
    let quantite = parseInt(document.getElementById('newSyQuantite').value) || 1;

    if (!symbole) { alert("Le N° SY est obligatoire."); return; }
    if (!designation) { alert("La désignation est obligatoire."); return; }

    let memeSymbole = cataloguePlanGlobal.filter(c =>
        String(c.symbole || "").trim().toLowerCase() === symbole.toLowerCase()
    );
    if (memeSymbole.some(c => String(c.plan || "").trim() === plan)) {
        alert("Ce symbole existe déjà avec ce plan. Recherche-le dans la barre SY.");
        return;
    }
    if (memeSymbole.length > 0 && !confirm("Ce symbole existe déjà sur un autre plan. Le créer quand même pour ce plan ?")) {
        return;
    }

    let refPlan = plan ? cataloguePlanGlobal.find(c => String(c.plan || "").trim() === plan) : null;
    let ligne = {
        pelican: refPlan ? refPlan.pelican : "",
        plan: plan,
        rep: rep,
        intitule: refPlan ? refPlan.intitule : "",
        symbole: symbole,
        quantite: quantite,
        designation: designation,
        created_by: localStorage.getItem('pelican_user_email') || 'inconnu'
    };

    let { data, error } = await window.supabaseClient
        .from('catalogue_plan')
        .insert([ligne])
        .select();

    if (error) { alert("Erreur Supabase : " + error.message); return; }

    let cree = (data && data.length > 0) ? data[0] : ligne;
    let articleCree = {
        pelican: cree.pelican || "",
        plan: String(cree.plan || "").trim(),
        rep: cree.rep || "000000",
        intitule: cree.intitule || "",
        symbole: String(cree.symbole || "").trim(),
        quantite: cree.quantite || 1,
        designation: cree.designation || ""
    };
    cataloguePlanGlobal.push(articleCree);

    fermerModalCreationSy();
    let input = document.getElementById('inputSymboleJson');
    if (input) input.value = articleCree.symbole;
    let sugg = document.getElementById('suggestionsJson');
    if (sugg) sugg.innerHTML = '';
    if (typeof afficherFicheJson === 'function') afficherFicheJson(articleCree);
}
