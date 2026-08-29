// ===== CONFIGURATION =====
const SUPABASE_URL = 'https://your-project-id.supabase.co';
const SUPABASE_ANON_KEY = 'your-anon-key';
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ===== STATE =====
let currentUser = null;
let currentProfile = null;
let currentPage = 'home';

// ===== DOM REFERENCES =====
const app = document.getElementById('app');
const navLinks = document.getElementById('navLinks');
const authLink = document.getElementById('authLink');
const hamburger = document.getElementById('hamburger');

// ===== ROUTING & RENDER =====
const pages = {
  home: renderHome,
  gallery: renderGallery,
  timeline: renderTimeline,
  activities: renderActivities,
  oursection: renderOurSection,
  login: renderLogin,
  signup: renderSignup,
  dashboard: renderDashboard,
  admin: renderAdminDashboard,
  adminHome: renderAdminHome,
  adminUsers: renderAdminUsers,
  adminGallery: renderAdminGallery,
  adminMemories: renderAdminMemories,
  adminActivities: renderAdminActivities,
  adminAnnouncements: renderAdminAnnouncements,
  adminOurSection: renderAdminOurSection,
  adminSettings: renderAdminSettings,
};

function navigate(page) {
  // Protect routes
  if (page === 'dashboard' && !currentUser) return navigate('login');
  if (page === 'admin' && !isAdmin()) return navigate('dashboard');
  if (page.startsWith('admin') && !isAdmin()) return navigate('dashboard');
  // Show page
  currentPage = page;
  const renderFn = pages[page];
  if (renderFn) renderFn();
  updateNav();
  window.scrollTo(0, 0);
}

// ===== AUTH HELPERS =====
function isAdmin() {
  return currentProfile && currentProfile.role === 'admin';
}

// ===== NAVIGATION UPDATE =====
function updateNav() {
  // Toggle auth link
  if (currentUser) {
    authLink.innerHTML = `<a href="#" data-page="dashboard">Dashboard</a>`;
    if (isAdmin()) {
      // Add admin link if not already
      const adminLink = document.querySelector('a[data-page="admin"]');
      if (!adminLink) {
        const li = document.createElement('li');
        li.innerHTML = `<a href="#" data-page="admin">Admin</a>`;
        navLinks.appendChild(li);
      }
    } else {
      const adminLink = document.querySelector('a[data-page="admin"]');
      if (adminLink) adminLink.parentElement.remove();
    }
  } else {
    authLink.innerHTML = `<a href="#" data-page="login">Login</a>`;
    const adminLink = document.querySelector('a[data-page="admin"]');
    if (adminLink) adminLink.parentElement.remove();
  }
  // Highlight active
  document.querySelectorAll('nav a').forEach(a => {
    a.classList.toggle('active', a.dataset.page === currentPage);
  });
  // Close mobile menu
  document.querySelector('nav ul')?.classList.remove('show');
}

// ===== EVENT DELEGATION =====
document.addEventListener('click', async (e) => {
  const link = e.target.closest('a[data-page]');
  if (link) {
    e.preventDefault();
    const page = link.dataset.page;
    if (page === 'logout') {
      await logout();
    } else {
      navigate(page);
    }
  }
  // Button handlers will be added inside render functions using event listeners.
});

hamburger.addEventListener('click', () => {
  document.querySelector('nav ul')?.classList.toggle('show');
});

// ===== AUTH FUNCTIONS =====
async function signUp(fullName, studentId, email, password, profilePicture) {
  // 1. Sign up with Supabase Auth
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, student_id: studentId }, // passed to trigger
    },
  });
  if (error) throw error;
  // Profile will be created by the trigger, but we can update profile picture later.
  if (profilePicture) {
    // Upload profile picture to storage and update profile
    // We'll handle that later.
  }
  return data;
}

async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

async function logout() {
  await supabase.auth.signOut();
  currentUser = null;
  currentProfile = null;
  navigate('home');
}

// ===== SESSION MANAGEMENT =====
supabase.auth.onAuthStateChange(async (event, session) => {
  if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
    currentUser = session?.user || null;
    if (currentUser) {
      // Fetch profile
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', currentUser.id)
        .single();
      if (!error && data) {
        currentProfile = data;
      }
      // Redirect to dashboard if on login/signup
      if (['login', 'signup'].includes(currentPage)) {
        navigate('dashboard');
      } else {
        // Re-render current page
        const renderFn = pages[currentPage];
        if (renderFn) renderFn();
      }
    }
    updateNav();
  } else if (event === 'SIGNED_OUT') {
    currentUser = null;
    currentProfile = null;
    navigate('home');
    updateNav();
  }
});

// On load, check session
(async function init() {
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    currentUser = data.session.user;
    // Fetch profile
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', currentUser.id)
      .single();
    if (profile) currentProfile = profile;
  }
  updateNav();
  navigate('home');
})();

// ===== PAGE RENDERERS =====

// ----- HOME -----
async function renderHome() {
  // Fetch section info
  const { data: info } = await supabase.from('section_info').select('*');
  const infoMap = info ? Object.fromEntries(info.map(i => [i.key, i.value])) : {};
  const welcome = infoMap.welcome_message || 'Welcome to our section!';
  const desc = infoMap.description || '';

  app.innerHTML = `
    <div class="page active">
      <div class="card">
        <h1>${infoMap.section_name || 'Computer 2A - Day'}</h1>
        <p>${infoMap.course || 'BIT - Comptech'}</p>
        <p>${infoMap.school || ''} | ${infoMap.school_year || ''}</p>
        <p style="margin-top:1rem;">${welcome}</p>
        <p>${desc}</p>
      </div>
      <div class="card">
        <h2>Recent Memories</h2>
        <div id="homeMemories">Loading...</div>
      </div>
    </div>
  `;
  // Load recent memories
  const { data: memories } = await supabase
    .from('memories')
    .select('*')
    .order('event_date', { ascending: false })
    .limit(3);
  const container = document.getElementById('homeMemories');
  if (memories && memories.length) {
    container.innerHTML = memories.map(m => `
      <div style="margin-bottom:1rem;border-bottom:1px solid #e5e7eb;padding-bottom:0.5rem;">
        <strong>${m.title}</strong> - ${new Date(m.event_date).toLocaleDateString()}
        <p>${m.description || ''}</p>
      </div>
    `).join('');
  } else {
    container.textContent = 'No memories yet.';
  }
}

// ----- GALLERY -----
async function renderGallery() {
  app.innerHTML = `
    <div class="page active">
      <h2>📸 Gallery</h2>
      <div class="gallery-grid" id="galleryGrid">
        <p>Loading photos...</p>
      </div>
    </div>
  `;
  // Fetch approved photos with user names
  const { data: photos, error } = await supabase
    .from('photos')
    .select('*, profiles(full_name)')
    .eq('status', 'approved')
    .order('created_at', { ascending: false });
  const grid = document.getElementById('galleryGrid');
  if (error) {
    grid.textContent = 'Error loading photos.';
    return;
  }
  if (!photos || photos.length === 0) {
    grid.textContent = 'No approved photos yet.';
    return;
  }
  grid.innerHTML = photos.map(p => `
    <div class="gallery-item">
      <img src="${supabase.storage.from('gallery').getPublicUrl(p.file_path).data.publicUrl}" alt="${p.caption || 'Photo'}" />
      <div class="caption">
        <strong>${p.caption || 'Untitled'}</strong>
        <br><small>${p.profiles?.full_name || 'Unknown'}</small>
        <br><small>${p.category || 'General'}</small>
      </div>
    </div>
  `).join('');
}

// ----- TIMELINE (Memories) -----
async function renderTimeline() {
  app.innerHTML = `
    <div class="page active">
      <h2>🕰️ Timeline</h2>
      <div id="timelineContainer">
        <p>Loading memories...</p>
      </div>
    </div>
  `;
  const { data: memories } = await supabase
    .from('memories')
    .select('*, profiles(full_name)')
    .order('event_date', { ascending: false });
  const container = document.getElementById('timelineContainer');
  if (!memories || memories.length === 0) {
    container.textContent = 'No memories yet.';
    return;
  }
  container.innerHTML = memories.map(m => `
    <div class="card">
      <h3>${m.title}</h3>
      <p><strong>Date:</strong> ${new Date(m.event_date).toLocaleDateString()}</p>
      <p>${m.description || ''}</p>
      <small>Added by ${m.profiles?.full_name || 'Unknown'}</small>
    </div>
  `).join('');
}

// ----- ACTIVITIES -----
async function renderActivities() {
  app.innerHTML = `
    <div class="page active">
      <h2>🎉 Activities</h2>
      <div id="activitiesContainer">
        <p>Loading activities...</p>
      </div>
    </div>
  `;
  const { data: activities } = await supabase
    .from('activities')
    .select('*')
    .order('activity_date', { ascending: false });
  const container = document.getElementById('activitiesContainer');
  if (!activities || activities.length === 0) {
    container.textContent = 'No activities yet.';
    return;
  }
  container.innerHTML = activities.map(a => `
    <div class="card">
      <h3>${a.title}</h3>
      <p><strong>Date:</strong> ${new Date(a.activity_date).toLocaleDateString()}</p>
      <p><strong>Location:</strong> ${a.location || 'N/A'}</p>
      <p>${a.description || ''}</p>
    </div>
  `).join('');
}

// ----- OUR SECTION -----
async function renderOurSection() {
  const { data: info } = await supabase.from('section_info').select('*');
  const map = info ? Object.fromEntries(info.map(i => [i.key, i.value])) : {};
  app.innerHTML = `
    <div class="page active">
      <div class="card">
        <h2>👥 Our Section</h2>
        <p><strong>Section:</strong> ${map.section_name || 'Computer 2A - Day'}</p>
        <p><strong>Course:</strong> ${map.course || 'BIT - Comptech'}</p>
        <p><strong>School:</strong> ${map.school || 'Not set'}</p>
        <p><strong>School Year:</strong> ${map.school_year || 'Not set'}</p>
        <p><strong>Description:</strong> ${map.description || ''}</p>
      </div>
      <div class="card">
        <h3>Section Officers</h3>
        <p>To be added by admin.</p>
      </div>
    </div>
  `;
}

// ----- LOGIN -----
function renderLogin() {
  app.innerHTML = `
    <div class="page active">
      <div class="card" style="max-width:400px;margin:0 auto;">
        <h2>🔑 Sign In</h2>
        <form id="loginForm">
          <label>Email</label>
          <input type="email" id="loginEmail" required />
          <label>Password</label>
          <input type="password" id="loginPassword" required />
          <button type="submit" class="btn">Sign In</button>
        </form>
        <p style="margin-top:1rem;">Don't have an account? <a href="#" data-page="signup">Sign Up</a></p>
        <div id="loginMessage" style="color:red;margin-top:0.5rem;"></div>
      </div>
    </div>
  `;
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    const msg = document.getElementById('loginMessage');
    try {
      await signIn(email, password);
      msg.textContent = 'Success! Redirecting...';
      msg.style.color = 'green';
    } catch (err) {
      msg.textContent = 'Invalid email or password.';
      msg.style.color = 'red';
    }
  });
}

// ----- SIGNUP -----
function renderSignup() {
  app.innerHTML = `
    <div class="page active">
      <div class="card" style="max-width:500px;margin:0 auto;">
        <h2>📝 Sign Up</h2>
        <form id="signupForm">
          <label>Full Name</label>
          <input type="text" id="signupName" required />
          <label>Student ID</label>
          <input type="text" id="signupStudentId" required />
          <label>Email</label>
          <input type="email" id="signupEmail" required />
          <label>Password</label>
          <input type="password" id="signupPassword" required minlength="6" />
          <label>Confirm Password</label>
          <input type="password" id="signupConfirm" required />
          <label>Profile Picture (optional)</label>
          <input type="file" id="signupPic" accept="image/*" />
          <button type="submit" class="btn">Sign Up</button>
        </form>
        <p style="margin-top:1rem;">Already have an account? <a href="#" data-page="login">Login</a></p>
        <div id="signupMessage"></div>
      </div>
    </div>
  `;
  document.getElementById('signupForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('signupName').value;
    const studentId = document.getElementById('signupStudentId').value;
    const email = document.getElementById('signupEmail').value;
    const password = document.getElementById('signupPassword').value;
    const confirm = document.getElementById('signupConfirm').value;
    const picFile = document.getElementById('signupPic').files[0];
    const msg = document.getElementById('signupMessage');

    if (password !== confirm) {
      msg.textContent = 'Passwords do not match.';
      msg.style.color = 'red';
      return;
    }
    try {
      // Sign up with metadata
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: name, student_id: studentId },
        },
      });
      if (error) throw error;
      // If email confirmation is enabled, user may need to verify.
      msg.textContent = 'Account created! Please check your email to verify (if enabled).';
      msg.style.color = 'green';
      // If we have a profile picture, upload it after profile exists (we could use a trigger but we'll do after signup)
      if (picFile && data.user) {
        // Wait a bit for profile to be created
        await new Promise(r => setTimeout(r, 1000));
        // Upload profile picture to storage
        const ext = picFile.name.split('.').pop();
        const filePath = `profiles/${data.user.id}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from('gallery')
          .upload(filePath, picFile);
        if (!uploadError) {
          // Update profile with picture URL
          const publicUrl = supabase.storage.from('gallery').getPublicUrl(filePath).data.publicUrl;
          await supabase.from('profiles').update({ profile_picture: publicUrl }).eq('id', data.user.id);
        }
      }
      // Optionally navigate to login after success
      setTimeout(() => navigate('login'), 2000);
    } catch (err) {
      msg.textContent = err.message;
      msg.style.color = 'red';
    }
  });
}

// ----- STUDENT DASHBOARD -----
async function renderDashboard() {
  if (!currentUser) return navigate('login');
  // Get stats: total photos uploaded by user, pending count
  const { data: photos } = await supabase
    .from('photos')
    .select('*')
    .eq('user_id', currentUser.id);
  const pending = photos ? photos.filter(p => p.status === 'pending').length : 0;
  const total = photos ? photos.length : 0;

  app.innerHTML = `
    <div class="page active">
      <h2>👋 Welcome, ${currentProfile?.full_name || 'Student'}!</h2>
      <div class="card">
        <h3>Your Stats</h3>
        <p>Total Photos: ${total}</p>
        <p>Pending Approval: ${pending}</p>
        <p>Approved: ${photos ? photos.filter(p => p.status === 'approved').length : 0}</p>
      </div>
      <div class="card">
        <h3>Your Photos</h3>
        <button class="btn" id="uploadBtn">📤 Upload New Photo</button>
        <div id="myPhotos" style="margin-top:1rem;"></div>
      </div>
      <div class="card">
        <h3>Profile</h3>
        <p>Name: ${currentProfile?.full_name}</p>
        <p>Student ID: ${currentProfile?.student_id}</p>
        <p>Email: ${currentProfile?.email}</p>
        <button class="btn" id="editProfileBtn">Edit Profile</button>
      </div>
      <button class="btn btn-danger" data-page="logout">Logout</button>
    </div>
  `;

  // Load user's photos
  const { data: userPhotos } = await supabase
    .from('photos')
    .select('*')
    .eq('user_id', currentUser.id)
    .order('created_at', { ascending: false });
  const myPhotosDiv = document.getElementById('myPhotos');
  if (userPhotos && userPhotos.length) {
    myPhotosDiv.innerHTML = userPhotos.map(p => `
      <div style="display:inline-block;margin:0.5rem;border:1px solid #ddd;padding:0.5rem;border-radius:8px;">
        <img src="${supabase.storage.from('gallery').getPublicUrl(p.file_path).data.publicUrl}" width="100" height="100" style="object-fit:cover;" />
        <p>${p.caption || ''}</p>
        <p>Status: <span style="color:${p.status === 'approved' ? 'green' : p.status === 'pending' ? 'orange' : 'red'}">${p.status}</span></p>
      </div>
    `).join('');
  } else {
    myPhotosDiv.textContent = 'You have not uploaded any photos yet.';
  }

  // Upload photo
  document.getElementById('uploadBtn').addEventListener('click', () => {
    // Show upload modal or inline form
    const container = document.getElementById('myPhotos');
    const form = document.createElement('div');
    form.innerHTML = `
      <div style="margin-top:1rem;border:1px solid #ddd;padding:1rem;border-radius:8px;">
        <h4>Upload Photo</h4>
        <label>Category</label>
        <input type="text" id="uploadCategory" placeholder="e.g. Event, Casual" />
        <label>Caption</label>
        <input type="text" id="uploadCaption" placeholder="Write a caption..." />
        <label>Photo</label>
        <input type="file" id="uploadFile" accept="image/*" required />
        <button class="btn btn-success" id="submitUpload">Submit</button>
        <button class="btn" id="cancelUpload">Cancel</button>
        <div id="uploadStatus"></div>
      </div>
    `;
    container.prepend(form);
    document.getElementById('cancelUpload').addEventListener('click', () => form.remove());
    document.getElementById('submitUpload').addEventListener('click', async () => {
      const file = document.getElementById('uploadFile').files[0];
      const category = document.getElementById('uploadCategory').value || 'General';
      const caption = document.getElementById('uploadCaption').value || '';
      const statusDiv = document.getElementById('uploadStatus');
      if (!file) { statusDiv.textContent = 'Please select a file.'; return; }
      // Validate file type and size
      const allowed = ['image/jpeg','image/png','image/webp'];
      if (!allowed.includes(file.type)) {
        statusDiv.textContent = 'Only JPG, PNG, WEBP allowed.';
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        statusDiv.textContent = 'File size must be under 5MB.';
        return;
      }
      // Generate unique filename
      const ext = file.name.split('.').pop();
      const fileName = `${currentUser.id}/${Date.now()}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('gallery')
        .upload(fileName, file);
      if (uploadErr) {
        statusDiv.textContent = 'Upload failed: ' + uploadErr.message;
        return;
      }
      // Save to photos table
      const { error: insertErr } = await supabase
        .from('photos')
        .insert({
          user_id: currentUser.id,
          file_path: fileName,
          category,
          caption,
          status: 'pending',
        });
      if (insertErr) {
        statusDiv.textContent = 'Database error: ' + insertErr.message;
        return;
      }
      statusDiv.textContent = 'Photo uploaded successfully! Pending approval.';
      setTimeout(() => { form.remove(); renderDashboard(); }, 1500);
    });
  });

  // Edit profile (simple inline)
  document.getElementById('editProfileBtn').addEventListener('click', () => {
    const name = prompt('Enter new full name:', currentProfile?.full_name || '');
    if (name && name.trim()) {
      supabase.from('profiles').update({ full_name: name.trim() }).eq('id', currentUser.id)
        .then(() => { currentProfile.full_name = name.trim(); renderDashboard(); });
    }
  });
}

// ----- ADMIN DASHBOARD (Main) -----
async function renderAdminDashboard() {
  if (!isAdmin()) return navigate('dashboard');
  // Fetch stats
  const { data: students } = await supabase.from('profiles').select('*', { count: 'exact' });
  const { data: photos } = await supabase.from('photos').select('*', { count: 'exact' });
  const { data: pending } = await supabase.from('photos').select('*', { count: 'exact' }).eq('status', 'pending');
  const { data: memories } = await supabase.from('memories').select('*', { count: 'exact' });
  const { data: activities } = await supabase.from('activities').select('*', { count: 'exact' });

  app.innerHTML = `
    <div class="page active">
      <h2>📊 Admin Dashboard</h2>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:1rem;">
        <div class="card"><h3>Students</h3><p>${students?.length || 0}</p></div>
        <div class="card"><h3>Total Photos</h3><p>${photos?.length || 0}</p></div>
        <div class="card"><h3>Pending</h3><p>${pending?.length || 0}</p></div>
        <div class="card"><h3>Memories</h3><p>${memories?.length || 0}</p></div>
        <div class="card"><h3>Activities</h3><p>${activities?.length || 0}</p></div>
      </div>
      <div style="margin-top:1rem;">
        <button class="btn" data-page="adminHome">Manage Home</button>
        <button class="btn" data-page="adminUsers">Manage Users</button>
        <button class="btn" data-page="adminGallery">Manage Gallery</button>
        <button class="btn" data-page="adminMemories">Manage Memories</button>
        <button class="btn" data-page="adminActivities">Manage Activities</button>
        <button class="btn" data-page="adminAnnouncements">Manage Announcements</button>
        <button class="btn" data-page="adminOurSection">Manage Our Section</button>
        <button class="btn" data-page="adminSettings">Settings</button>
        <button class="btn btn-danger" data-page="logout">Logout</button>
      </div>
    </div>
  `;
}

// ----- ADMIN: Home -----
async function renderAdminHome() {
  if (!isAdmin()) return navigate('dashboard');
  const { data: info } = await supabase.from('section_info').select('*');
  const map = info ? Object.fromEntries(info.map(i => [i.key, i.value])) : {};
  app.innerHTML = `
    <div class="page active">
      <h2>🏠 Manage Home</h2>
      <div class="card">
        <form id="homeForm">
          <label>Section Name</label>
          <input type="text" id="sName" value="${map.section_name || ''}" />
          <label>Course</label>
          <input type="text" id="sCourse" value="${map.course || ''}" />
          <label>School</label>
          <input type="text" id="sSchool" value="${map.school || ''}" />
          <label>School Year</label>
          <input type="text" id="sYear" value="${map.school_year || ''}" />
          <label>Welcome Message</label>
          <textarea id="sWelcome">${map.welcome_message || ''}</textarea>
          <label>Description</label>
          <textarea id="sDesc">${map.description || ''}</textarea>
          <button type="submit" class="btn">Save Changes</button>
        </form>
        <div id="homeMessage"></div>
      </div>
      <button class="btn" data-page="admin">⬅ Back to Admin</button>
    </div>
  `;
  document.getElementById('homeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
      section_name: document.getElementById('sName').value,
      course: document.getElementById('sCourse').value,
      school: document.getElementById('sSchool').value,
      school_year: document.getElementById('sYear').value,
      welcome_message: document.getElementById('sWelcome').value,
      description: document.getElementById('sDesc').value,
    };
    const msg = document.getElementById('homeMessage');
    try {
      for (const [key, value] of Object.entries(data)) {
        await supabase.from('section_info').upsert({ key, value }, { onConflict: 'key' });
      }
      msg.textContent = 'Saved successfully!';
      msg.style.color = 'green';
    } catch (err) {
      msg.textContent = 'Error: ' + err.message;
      msg.style.color = 'red';
    }
  });
}

// ----- ADMIN: Users -----
async function renderAdminUsers() {
  if (!isAdmin()) return navigate('dashboard');
  const { data: users } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
  app.innerHTML = `
    <div class="page active">
      <h2>👥 Manage Users</h2>
      <div class="card">
        <table style="width:100%;border-collapse:collapse;">
          <thead><tr><th>Name</th><th>Student ID</th><th>Email</th><th>Role</th><th>Action</th></tr></thead>
          <tbody>
            ${users && users.map(u => `
              <tr>
                <td>${u.full_name}</td>
                <td>${u.student_id}</td>
                <td>${u.email}</td>
                <td>${u.role}</td>
                <td>
                  <button class="btn btn-warning" data-userid="${u.id}" data-action="toggleRole">Toggle Role</button>
                  <button class="btn btn-danger" data-userid="${u.id}" data-action="delete">Delete</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <button class="btn" data-page="admin">⬅ Back</button>
    </div>
  `;
  // Event delegation for user actions
  document.querySelectorAll('[data-action="toggleRole"]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const userId = btn.dataset.userid;
      const user = users.find(u => u.id === userId);
      if (!user) return;
      const newRole = user.role === 'admin' ? 'student' : 'admin';
      if (confirm(`Change role of ${user.full_name} to ${newRole}?`)) {
        await supabase.from('profiles').update({ role: newRole }).eq('id', userId);
        renderAdminUsers();
      }
    });
  });
  document.querySelectorAll('[data-action="delete"]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const userId = btn.dataset.userid;
      if (confirm('Delete this user and all their data? This cannot be undone.')) {
        // Delete from auth.users (requires admin privileges via Supabase)
        // We'll use supabase.auth.admin.deleteUser() - but that needs service role key.
        // For simplicity, we'll delete from profiles and photos, etc., but auth user remains.
        // Better to use service role, but we'll just delete profile and content.
        await supabase.from('profiles').delete().eq('id', userId);
        renderAdminUsers();
      }
    });
  });
}

// ----- ADMIN: Gallery (Manage all photos) -----
async function renderAdminGallery() {
  if (!isAdmin()) return navigate('dashboard');
  const { data: photos } = await supabase
    .from('photos')
    .select('*, profiles(full_name)')
    .order('created_at', { ascending: false });
  app.innerHTML = `
    <div class="page active">
      <h2>📸 Manage Gallery</h2>
      <div class="card">
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:1rem;">
          ${photos && photos.map(p => `
            <div style="border:1px solid #ddd;padding:0.5rem;border-radius:8px;">
              <img src="${supabase.storage.from('gallery').getPublicUrl(p.file_path).data.publicUrl}" width="100%" height="150" style="object-fit:cover;" />
              <p><strong>${p.caption || ''}</strong></p>
              <p>By ${p.profiles?.full_name || 'Unknown'}</p>
              <p>Status: <span style="color:${p.status === 'approved' ? 'green' : p.status === 'pending' ? 'orange' : 'red'}">${p.status}</span></p>
              <button class="btn btn-success" data-photoid="${p.id}" data-action="approve">Approve</button>
              <button class="btn btn-warning" data-photoid="${p.id}" data-action="reject">Reject</button>
              <button class="btn btn-danger" data-photoid="${p.id}" data-action="deletePhoto">Delete</button>
            </div>
          `).join('')}
        </div>
      </div>
      <button class="btn" data-page="admin">⬅ Back</button>
    </div>
  `;
  // Handle actions
  document.querySelectorAll('[data-action="approve"]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.photoid;
      await supabase.from('photos').update({ status: 'approved' }).eq('id', id);
      renderAdminGallery();
    });
  });
  document.querySelectorAll('[data-action="reject"]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.photoid;
      await supabase.from('photos').update({ status: 'rejected' }).eq('id', id);
      renderAdminGallery();
    });
  });
  document.querySelectorAll('[data-action="deletePhoto"]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.photoid;
      if (confirm('Delete this photo permanently?')) {
        // First get file path
        const { data: photo } = await supabase.from('photos').select('file_path').eq('id', id).single();
        if (photo) {
          await supabase.storage.from('gallery').remove([photo.file_path]);
        }
        await supabase.from('photos').delete().eq('id', id);
        renderAdminGallery();
      }
    });
  });
}

// ----- ADMIN: Memories -----
async function renderAdminMemories() {
  if (!isAdmin()) return navigate('dashboard');
  const { data: memories } = await supabase.from('memories').select('*').order('event_date', { ascending: false });
  app.innerHTML = `
    <div class="page active">
      <h2>🕐 Manage Memories</h2>
      <div class="card">
        <h3>Add New Memory</h3>
        <form id="memoryForm">
          <label>Title</label>
          <input type="text" id="memTitle" required />
          <label>Description</label>
          <textarea id="memDesc"></textarea>
          <label>Event Date</label>
          <input type="date" id="memDate" required />
          <button type="submit" class="btn">Add Memory</button>
        </form>
        <div id="memMsg"></div>
      </div>
      <div class="card">
        <h3>Existing Memories</h3>
        ${memories && memories.map(m => `
          <div style="border-bottom:1px solid #ddd;padding:0.5rem 0;">
            <strong>${m.title}</strong> - ${new Date(m.event_date).toLocaleDateString()}
            <p>${m.description || ''}</p>
            <button class="btn btn-danger" data-memid="${m.id}">Delete</button>
          </div>
        `).join('')}
      </div>
      <button class="btn" data-page="admin">⬅ Back</button>
    </div>
  `;
  document.getElementById('memoryForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('memTitle').value;
    const description = document.getElementById('memDesc').value;
    const event_date = document.getElementById('memDate').value;
    const msg = document.getElementById('memMsg');
    try {
      await supabase.from('memories').insert({ title, description, event_date, created_by: currentUser.id });
      msg.textContent = 'Memory added!';
      msg.style.color = 'green';
      setTimeout(renderAdminMemories, 1000);
    } catch (err) {
      msg.textContent = err.message;
      msg.style.color = 'red';
    }
  });
  document.querySelectorAll('[data-memid]').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (confirm('Delete this memory?')) {
        await supabase.from('memories').delete().eq('id', btn.dataset.memid);
        renderAdminMemories();
      }
    });
  });
}

// ----- ADMIN: Activities (similar to memories) -----
async function renderAdminActivities() {
  if (!isAdmin()) return navigate('dashboard');
  const { data: activities } = await supabase.from('activities').select('*').order('activity_date', { ascending: false });
  app.innerHTML = `
    <div class="page active">
      <h2>🎉 Manage Activities</h2>
      <div class="card">
        <h3>Add New Activity</h3>
        <form id="activityForm">
          <label>Title</label>
          <input type="text" id="actTitle" required />
          <label>Description</label>
          <textarea id="actDesc"></textarea>
          <label>Location</label>
          <input type="text" id="actLocation" />
          <label>Activity Date</label>
          <input type="date" id="actDate" required />
          <button type="submit" class="btn">Add Activity</button>
        </form>
        <div id="actMsg"></div>
      </div>
      <div class="card">
        <h3>Existing Activities</h3>
        ${activities && activities.map(a => `
          <div style="border-bottom:1px solid #ddd;padding:0.5rem 0;">
            <strong>${a.title}</strong> - ${new Date(a.activity_date).toLocaleDateString()} (${a.location || ''})
            <p>${a.description || ''}</p>
            <button class="btn btn-danger" data-actid="${a.id}">Delete</button>
          </div>
        `).join('')}
      </div>
      <button class="btn" data-page="admin">⬅ Back</button>
    </div>
  `;
  document.getElementById('activityForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('actTitle').value;
    const description = document.getElementById('actDesc').value;
    const location = document.getElementById('actLocation').value;
    const activity_date = document.getElementById('actDate').value;
    const msg = document.getElementById('actMsg');
    try {
      await supabase.from('activities').insert({ title, description, location, activity_date });
      msg.textContent = 'Activity added!';
      msg.style.color = 'green';
      setTimeout(renderAdminActivities, 1000);
    } catch (err) {
      msg.textContent = err.message;
      msg.style.color = 'red';
    }
  });
  document.querySelectorAll('[data-actid]').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (confirm('Delete this activity?')) {
        await supabase.from('activities').delete().eq('id', btn.dataset.actid);
        renderAdminActivities();
      }
    });
  });
}

// ----- ADMIN: Announcements -----
async function renderAdminAnnouncements() {
  if (!isAdmin()) return navigate('dashboard');
  const { data: announcements } = await supabase.from('announcements').select('*, profiles(full_name)').order('created_at', { ascending: false });
  app.innerHTML = `
    <div class="page active">
      <h2>📢 Manage Announcements</h2>
      <div class="card">
        <h3>New Announcement</h3>
        <form id="announceForm">
          <label>Title</label>
          <input type="text" id="annTitle" required />
          <label>Content</label>
          <textarea id="annContent" required></textarea>
          <button type="submit" class="btn">Post Announcement</button>
        </form>
        <div id="annMsg"></div>
      </div>
      <div class="card">
        <h3>All Announcements</h3>
        ${announcements && announcements.map(a => `
          <div style="border-bottom:1px solid #ddd;padding:0.5rem 0;">
            <strong>${a.title}</strong> <small>by ${a.profiles?.full_name || 'Admin'}</small>
            <p>${a.content}</p>
            <small>${new Date(a.created_at).toLocaleString()}</small>
            <button class="btn btn-danger" data-annid="${a.id}">Delete</button>
          </div>
        `).join('')}
      </div>
      <button class="btn" data-page="admin">⬅ Back</button>
    </div>
  `;
  document.getElementById('announceForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('annTitle').value;
    const content = document.getElementById('annContent').value;
    const msg = document.getElementById('annMsg');
    try {
      await supabase.from('announcements').insert({ title, content, created_by: currentUser.id });
      msg.textContent = 'Announcement posted!';
      msg.style.color = 'green';
      setTimeout(renderAdminAnnouncements, 1000);
    } catch (err) {
      msg.textContent = err.message;
      msg.style.color = 'red';
    }
  });
  document.querySelectorAll('[data-annid]').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (confirm('Delete this announcement?')) {
        await supabase.from('announcements').delete().eq('id', btn.dataset.annid);
        renderAdminAnnouncements();
      }
    });
  });
}

// ----- ADMIN: Our Section (edit section info) -----
// We already have adminHome that covers section info, but we can add a dedicated page
async function renderAdminOurSection() {
  // Reuse adminHome which already edits section_info
  renderAdminHome();
}

// ----- ADMIN: Settings (placeholder) -----
async function renderAdminSettings() {
  if (!isAdmin()) return navigate('dashboard');
  app.innerHTML = `
    <div class="page active">
      <h2>⚙️ Settings</h2>
      <div class="card">
        <p>Additional settings can be added here (e.g., site title, features toggle).</p>
        <p>Currently, all settings are managed via the Home page and database.</p>
      </div>
      <button class="btn" data-page="admin">⬅ Back</button>
    </div>
  `;
}