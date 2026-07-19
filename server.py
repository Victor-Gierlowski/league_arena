import os
import base64
import requests
import urllib3
from flask import Flask, jsonify, render_template_string

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

app = Flask(__name__)
#                .
#                  .
#              . ;.
#               .;
#                ;;.
#              ;.;;
#              ;;;;.
#              ;;;;;
#              ;;;;;
#              ;;;;;
#              ;;;;;
#              ;;;;;
#            ..;;;;;..
#             ':::::'
#               ':`
#         LOCFILE LOCATION (Direct to league of legends installation folder)
LOCKFILE_PATH = r"C:\Riot Games\League of Legends\lockfile"

# --- CORS ---
@app.after_request
def after_request(response):
    response.headers.add('Access-Control-Allow-Origin', '*')
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type,Authorization')
    response.headers.add('Access-Control-Allow-Methods', 'GET,OPTIONS')
    return response

def get_lcu_credentials():
    try:
        with open(LOCKFILE_PATH, 'r') as f:
            data = f.read().split(':')
            return data[2], data[3] 
    except FileNotFoundError:
        return None, None

@app.route('/api/available-champions')
def available_champions():
    port, password = get_lcu_credentials()
    if not port:
        return jsonify({"error": "Lockfile introuvable."}), 400

    auth = base64.b64encode(f"riot:{password}".encode()).decode('utf-8')
    headers = {"Authorization": f"Basic {auth}"}

    try:
        session_url = f"https://127.0.0.1:{port}/lol-champ-select/v1/session"
        session_resp = requests.get(session_url, headers=headers, verify=False)
        
        if session_resp.status_code != 200:
            return jsonify({"error": "Tu n'es pas en Champ Select."}), 404
            
        session_data = session_resp.json()

        # ARAM
        if session_data.get('benchEnabled', False):
            available = [c['championId'] for c in session_data.get('benchChampions', [])]
            local_cell = session_data.get('localPlayerCellId')
            for p in session_data.get('myTeam', []):
                if p.get('cellId') == local_cell and p.get('championId'):
                    available.append(p['championId'])
            return jsonify(list(set(available)))

        # ARENA / DRAFT / BLIND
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
    print("Serveur lancé sur http://127.0.0.1:5000")
    app.run(port=5000)