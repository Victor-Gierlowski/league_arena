import os
import json
import base64
import requests
import urllib3
import tkinter as tk
from tkinter import filedialog, messagebox
from flask import Flask, jsonify

# Désactiver les alertes de sécurité pour le certificat auto-signé
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

app = Flask(__name__)

CONFIG_FILE = "lcu_config.json"
lockfile_dir = ""

def load_config():
    """Charge le chemin sauvegardé s'il existe."""
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, 'r') as f:
                return json.load(f).get("lol_path", "")
        except:
            pass
    return ""

def save_config(path):
    """Sauvegarde le chemin pour les futurs lancements."""
    with open(CONFIG_FILE, 'w') as f:
        json.dump({"lol_path": path}, f)

def init_lol_directory():
    """Détermine le dossier de LoL (Sauvegarde > Défaut > Demande à l'utilisateur)."""
    global lockfile_dir
    
    # 1. Vérifier si un dossier est déjà sauvegardé
    saved_path = load_config()
    if saved_path and os.path.exists(os.path.join(saved_path, "LeagueClient.exe")):
        lockfile_dir = saved_path
        return

    # 2. Vérifier le chemin par défaut classique
    default_path = r"C:\Riot Games\League of Legends"
    if os.path.exists(os.path.join(default_path, "LeagueClient.exe")):
        lockfile_dir = default_path
        save_config(default_path)
        return

    # 3. Demander à l'utilisateur via une interface graphique
    root = tk.Tk()
    root.withdraw() # Cache la fenêtre principale de tkinter
    root.attributes('-topmost', True) # Force la fenêtre au premier plan
    
    while True:
        messagebox.showinfo(
            "Dossier introuvable", 
            "Dossier League of Legends introuvable.\n\nVeuillez sélectionner le dossier contenant 'LeagueClient.exe'."
        )
        selected_path = filedialog.askdirectory(title="Sélectionnez le dossier League of Legends")
        
        # Si l'utilisateur clique sur "Annuler" ou ferme la fenêtre
        if not selected_path:
            print("Annulation. Fermeture du programme.")
            os._exit(0)
            
        # Vérification que c'est bien le bon dossier
        if os.path.exists(os.path.join(selected_path, "LeagueClient.exe")):
            lockfile_dir = selected_path
            save_config(selected_path)
            print(f"Dossier validé et sauvegardé : {selected_path}")
            break
        else:
            retry = messagebox.askyesno(
                "Fichier introuvable", 
                "Le fichier 'LeagueClient.exe' n'est pas dans ce dossier. Voulez-vous réessayer ?"
            )
            if not retry:
                os._exit(0)

# --- Autoriser le CORS pour GitHub Pages ---
@app.after_request
def after_request(response):
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type,Authorization')
    response.headers.add('Access-Control-Allow-Methods', 'GET,OPTIONS')
    return response

def get_lcu_credentials():
    lockfile_path = os.path.join(lockfile_dir, 'lockfile')
    try:
        with open(lockfile_path, 'r') as f:
            data = f.read().split(':')
            return data[2], data[3] # port, password
    except FileNotFoundError:
        return None, None

@app.route('/api/anvils')
def get_anvils():
    # 1. Récupération des credentials (nécessaire ici car la fonction est isolée)
    port, password = get_lcu_credentials()
    if not port:
        return jsonify([]) # Retourne un tableau vide si le jeu n'est pas lancé

    # 2. Préparation de l'authentification
    auth = base64.b64encode(f"riot:{password}".encode()).decode('utf-8')
    headers = {"Authorization": f"Basic {auth}"}

    try:
        # 3. Appel de l'API Riot (avec la faute de frappe officielle)
        url = f"https://127.0.0.1:{port}/lol-lobby-team-builder/champ-select/v1/crowd-favorte-champion-list"
        resp = requests.get(url, headers=headers, verify=False)
        
        if resp.status_code == 200:
            return jsonify(resp.json())
        
        # Si ce n'est pas 200, on retourne une liste vide pour éviter de casser le frontend
        return jsonify([])
        
    except Exception as e:
        print(f"Erreur lors de la récupération des enclumes : {e}")
        return jsonify([])

    # Pour tester, décommente simplement la ligne ci-dessous et commente le bloc 'try' au-dessus
    # return jsonify([98, 5, 54, 902, 21])
@app.route('/api/available-champions')
def available_champions():
    # 1. Récupération des credentials (obligatoire au début)
    port, password = get_lcu_credentials()
    if not port:
        return jsonify({"error": "Lockfile introuvable."}), 400

    auth = base64.b64encode(f"riot:{password}".encode()).decode('utf-8')
    headers = {"Authorization": f"Basic {auth}"}

    try:
        # 2. Récupération de la session
        session_url = f"https://127.0.0.1:{port}/lol-champ-select/v1/session"
        session_resp = requests.get(session_url, headers=headers, verify=False)
        
        if session_resp.status_code != 200:
            return jsonify({"error": "Tu n'es pas en Champ Select."}), 404
            
        session_data = session_resp.json()

        # 3. Logique de récupération des champions (déjà en place)
        if session_data.get('benchEnabled', False):
            available = [c['championId'] for c in session_data.get('benchChampions', [])]
            local_cell = session_data.get('localPlayerCellId')
            for p in session_data.get('myTeam', []):
                if p.get('cellId') == local_cell and p.get('championId'):
                    available.append(p['championId'])
            return jsonify(list(set(available)))

        pickable_resp = requests.get(f"https://127.0.0.1:{port}/lol-champ-select/v1/pickable-champion-ids", headers=headers, verify=False)
        if pickable_resp.status_code != 200:
            return jsonify({"error": "Impossible de lire la collection."}), 500
            
        available_ids = set(pickable_resp.json())
        unavailable_ids = set()

        bans = session_data.get('bans', {})
        unavailable_ids.update(bans.get('myTeamBans', []))
        unavailable_ids.update(bans.get('theirTeamBans', []))

        for action_group in session_data.get('actions', []):
            for action in action_group:
                if action.get('completed') and action.get('championId'):
                    unavailable_ids.add(action['championId'])

        final_ids = [cid for cid in (available_ids - unavailable_ids) if cid > 0]
        return jsonify(final_ids)

    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    # Initialisation du dossier avant de lancer le serveur
    init_lol_directory()
    print("========================================")
    print("🚀 Serveur LCU API Local Démarré !")
    print("Écoute sur : http://127.0.0.1:5000")
    print("Ne fermez pas cette fenêtre.")
    print("========================================")
    
    # Pour un exécutable, on désactive les logs massifs de Flask pour garder la console propre
    import logging
    log = logging.getLogger('werkzeug')
    log.setLevel(logging.ERROR)
    
    app.run(port=5000)