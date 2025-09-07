import os
from flask import Flask, request, jsonify, render_template
from supabase import create_client
from dotenv import load_dotenv
from datetime import datetime, timezone, timedelta
from flask_cors import CORS
from supabase_auth.errors import AuthApiError

load_dotenv()

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}})

SUPABASE_URL = "https://gqmrupoighrxqrmhexgc.supabase.co"
SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxbXJ1cG9pZ2hyeHFybWhleGdjIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1NjQ0ODM3OSwiZXhwIjoyMDcyMDI0Mzc5fQ.7ZxAkg8gTF3J3mdKHYn6kyP8erd4UDAJoLtfyJWvWeY"
supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

# ---------------- Register ----------------

@app.route('/register', methods=['POST'])
def register():
    data = request.get_json()
    print("Register request data:", data)

    email = data.get('email')
    password = data.get('password')
    username = data.get('username')
    role = data.get('role', 'user').lower()

    print("Role received:", role)

    if not all([email, password, username, role]):
        return jsonify({'error': 'All fields are required'}), 400
    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters'}), 400

    # Only block admin registration explicitly
    if role == 'admin':
        return jsonify({'error': 'User not allowed'}), 403

    try:
        res = supabase.auth.admin.create_user({
            "email": email,
            "password": password,
            "email_confirm": True
        })
        print("User create response:", res)

        user_id = res.user.id

        profile_res = supabase.from_('profiles').insert({
            'id': user_id,
            'username': username,
            'role': role,
            'status': 'Active'
        }).execute()

        print("Profile insert response:", profile_res)

        # Error handling based on response structure
        if hasattr(profile_res, 'error') and profile_res.error:
            return jsonify({'error': profile_res.error.message}), 400
        elif isinstance(profile_res, dict) and profile_res.get('error'):
            return jsonify({'error': profile_res['error']['message']}), 400
        elif hasattr(profile_res, 'status_code') and profile_res.status_code not in [200, 201]:
            return jsonify({'error': 'Failed to insert profile'}), 400

        return jsonify({'message': 'Signup successful! You can now log in.'}), 200

    except Exception as e:
        print("Exception on register:", e)
        return jsonify({'error': str(e)}), 500

# ---------------- Login ----------------
@app.route('/login', methods=['POST'])
def login():
    data = request.get_json()
    email = data.get('email')
    password = data.get('password')

    if not email or not password:
        return jsonify({'error': 'Email and password required'}), 400

    try:
        res = supabase.auth.sign_in_with_password({"email": email, "password": password})
        if not res.session:
            return jsonify({'error': 'Invalid credentials'}), 401

        user_id = res.user.id
        profile_res = supabase.from_('profiles').select('*').eq('id', user_id).single().execute()
        profile = profile_res.data

        return jsonify({
            'access_token': res.session.access_token if res.session else None,
            'refresh_token': res.session.refresh_token if res.session else None,
            'user_id': user_id,
            'role': profile.get('role', 'user'),
            'username': profile.get('username')
        }), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ---------------- Admin Dashboard ----------------
@app.route('/admin_dashboard')
def admin_dashboard():
    return render_template('admindashboard.html')

# ---------------- User Profile ----------------
@app.route('/user/profile', methods=['GET'])
def get_profile():
    user_res = supabase.auth.get_user()
    if user_res.user is None:
        return jsonify({'error': 'User not authenticated'}), 401

    user_id = user_res.user.id
    profile_res = supabase.from_('profiles').select('username, role, status, father_name, mother_name, phone_number, place, email').eq('id', user_id).single().execute()

    if profile_res.data is None:
        return jsonify({'error': 'Profile not found'}), 404

    return jsonify(profile_res.data), 200

@app.route('/user/profile', methods=['PUT'])
def update_profile():
    data = request.get_json()
    user_id = data.get('user_id')  # frontend must send this now

    if not user_id:
        return jsonify({'error': 'User ID is required'}), 401

    update_data = {}
    allowed_fields = ['father_name', 'mother_name', 'phone_number', 'place', 'username', 'email']
    for field in allowed_fields:
        if field in data:
            update_data[field] = data[field]

    res = supabase.from_('profiles').update(update_data).eq('id', user_id).execute()
    if hasattr(res, 'error') and res.error:
        return jsonify({'error': res.error.message}), 400
    return jsonify({'message': 'Profile updated'}), 200

# ---------------- Admin User Management ----------------
@app.route('/admin/block_user/<int:user_id>', methods=['PUT'])
def admin_block_user(user_id):
    res = supabase.from_('profiles').update({'status': 'Blocked'}).eq('id', user_id).execute()
    if hasattr(res, 'error') and res.error:
        return jsonify({'error': res.error.message}), 400
    return jsonify({'message': 'User blocked'}), 200

@app.route('/admin/unblock_user/<int:user_id>', methods=['PUT'])
def admin_unblock_user(user_id):
    res = supabase.from_('profiles').update({'status': 'Active'}).eq('id', user_id).execute()
    if hasattr(res, 'error') and res.error:
        return jsonify({'error': res.error.message}), 400
    return jsonify({'message': 'User unblocked'}), 200

@app.route('/admin/edit_user/<int:user_id>', methods=['PUT'])
def edit_user(user_id):
    data = request.get_json()
    res = supabase.from_('profiles').update({
        'role': data.get('role'),
        'username': data.get('username'),
        'email': data.get('email')
    }).eq('id', user_id).execute()
    if hasattr(res, 'error') and res.error:
        return jsonify({'error': res.error.message}), 400
    return jsonify({'message': 'User updated'}), 200

@app.route('/admin/get_users', methods=['GET'])
def admin_get_users():
    try:
        res = supabase.from_('profiles').select('id, username, role, status, email').order('username').execute()
        if hasattr(res, 'error') and res.error:
            return jsonify({'error': res.error.message}), 400
        return jsonify(res.data), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ---------------- Admin Stats ----------------
@app.route('/admin/get_stats', methods=['GET'])
def get_stats():
    try:
        total = supabase.from_('profiles').select('id').eq('role', 'user').execute()
        active = supabase.from_('profiles').select('id').eq('status', 'Active').execute()
        plans = supabase.from_('nutrition_plans').select('id').execute()
        quizzes = supabase.from_('quizzes').select('id').execute()

        total_users_count = len(total.data) if total and total.data else 0
        active_users_count = len(active.data) if active and active.data else 0
        nutrition_plans_count = len(plans.data) if plans and plans.data else 0
        quizzes_taken_count = len(quizzes.data) if quizzes and quizzes.data else 0

        print("Total users count:", total_users_count)
        print("Active users count:", active_users_count)
        print("Nutrition plans count:", nutrition_plans_count)
        print("Quizzes taken count:", quizzes_taken_count)

        return jsonify({
            'total_users': total_users_count,
            'active_users': active_users_count,
            'nutrition_plans': nutrition_plans_count,
            'quizzes_taken': quizzes_taken_count
        }), 200
    except Exception as e:
        print("Error in get_stats:", str(e))
        return jsonify({'error': str(e)}), 500



# ---------------- Feedback ----------------
from flask import Flask, request, jsonify

@app.route('/feedback', methods=['POST'])
def submit_feedback():
    data = request.get_json()
    user_email = data.get('user_email')
    message = data.get('message')

    if not user_email or not message:
        return jsonify({'error': 'Email and message are required'}), 400

    try:
        response = supabase.table('feedback').insert({
            'user_email': user_email,
            'message': message,
            'created_at': 'now()'
        }).execute()
        return jsonify({'message': 'Feedback submitted successfully!'}), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    
@app.route('/get_feedbacks', methods=['GET'])
def get_feedbacks():
    try:
        response = supabase.table('feedback').select('*').execute()
        return jsonify(response.data)
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# ---------------- Quiz ----------------
@app.route('/admin/add_quiz', methods=['POST'])
def add_quiz():
    data = request.json
    response = supabase.table('quizzes').insert({
        'title': data.get('title'),
        'question': data.get('question'),
        'options': data.get('options'),
        'answer': data.get('answer'),
        'language': data.get('language', 'ta'),
        'week_number': data.get('week_number', 1),
        'is_published': data.get('is_published', True)
    }).execute()
    if hasattr(response, 'error') and response.error:
        return jsonify({"error": response.error.message}), 400
    return jsonify({"message": "Quiz added successfully"}), 200

@app.route('/admin/quizzes', methods=['GET'])
def get_quizzes():
    language = request.args.get('language', 'ta')
    response = supabase.table('quizzes').select('*').eq('language', language).order('id').execute()
    if hasattr(response, 'error') and response.error:
        return jsonify({"error": response.error.message}), 400
    return jsonify(response.data), 200

@app.route('/submit_quiz', methods=['POST'])
def submit_quiz():
    data = request.json
    try:
        # Example: Validate required fields
        for field in ['user_id', 'quiz_id', 'score', 'total_questions']:
            if field not in data:
                return jsonify({"error": f"Missing required field: {field}"}), 400

        response = supabase.table('user_quiz_results').insert({
            'user_id': data['user_id'],
            'quiz_id': data['quiz_id'],
            'score': data['score'],
            'total_questions': data['total_questions'],
            'completed_at': datetime.now(timezone.utc).isoformat()
        }).execute()
        if hasattr(response, 'error') and response.error:
            return jsonify({"error": response.error.message}), 500
        return jsonify({"message": "Quiz submitted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/user/completed_quizzes_count")
def completed_quizzes_count():
    user_id = request.args.get("user_id", type=int)
    if user_id is None:
        return jsonify({"error": "user_id is required"}), 400

    response = supabase.table('user_quiz_results').select('id').eq('user_id', user_id).execute()
    if hasattr(response, 'error') and response.error:
        return jsonify({"error": response.error.message}), 500

    count = len(response.data) if response.data else 0
    return jsonify({"count": count})

@app.route('/admin/recent_quiz_submissions', methods=['GET'])
def recent_quiz_submissions():
    try:
        response = supabase.table('user_results')\
            .select('*')\
            .order('completed_at', desc=True)\
            .limit(10)\
            .execute()
        if hasattr(response, 'error') and response.error:
            return jsonify({"error": response.error.message}), 400
        return jsonify(response.data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ---------------- New Quizzes ----------------
@app.route('/admin/new_quizzes', methods=['GET'])
def new_quizzes():
    try:
        seven_days_ago = datetime.utcnow() - timedelta(days=7)
        response = supabase.from_('quizzes')\
            .select('id, title, week_number, created_at')\
            .gte('created_at', seven_days_ago.isoformat())\
            .order('created_at', desc=True)\
            .execute()
        if hasattr(response, 'error') and response.error:
            return jsonify({"error": response.error.message}), 400

        return jsonify(response.data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    
@app.route('/get_user/<user_id>', methods=['GET'])
def get_user(user_id):
    try:
        res = supabase.from_('profiles').select('email, username').eq('id', user_id).single().execute()
        if hasattr(res, 'error') and res.error:
            return jsonify({'error': res.error.message}), 400
        if res.data is None:
            return jsonify({'error': 'User not found'}), 404
        return jsonify(res.data), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/get_user_additional/<user_id>', methods=['GET'])
def get_user_additional(user_id):
    try:
        res = supabase.from_('profiles').select('father_name, mother_name, phone_number, place').eq('id', user_id).single().execute()
        if hasattr(res, 'error') and res.error:
            return jsonify({'error': res.error.message}), 400
        if res.data is None:
            return jsonify({'error': 'User details not found'}), 404
        return jsonify(res.data), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500


if __name__ == '__main__':
    app.run(debug=True)
