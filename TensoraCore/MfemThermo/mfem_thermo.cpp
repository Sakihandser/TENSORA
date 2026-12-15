// TENSORA thermo-mechanical coupling driver on MFEM 4.10.
//
// This driver only wires files to MFEM 4.10 library calls built from the
// unmodified upstream source:
//   * Thermal stage: H1 scalar space, DiffusionIntegrator (conduction),
//     MassIntegrator (transient heat capacity with Backward Euler stepping),
//     BoundaryMassIntegrator + BoundaryLFIntegrator (Robin convection and
//     Neumann surface heat flux), DomainLFIntegrator (volumetric heat source),
//     FormLinearSystem, CGSolver + GSSmoother, and DiffusionIntegrator::ComputeElementFlux.
//   * Mechanical stage (sequential linear thermo-elasticity): H1 vector space,
//     ElasticityIntegrator (Lamé parameters; reduced lambda* in 2D plane stress),
//     MixedBilinearForm with VectorDivergenceIntegrator (consistent thermal load
//     integral beta * (T - T_ref) * div(v)), FormLinearSystem, CGSolver + GSSmoother,
//     and ElasticityIntegrator::ComputeElementFlux minus thermal stress.
//
// Usage: mfem_thermo <job-directory>
//   input : thermo.mesh (MFEM v1.0, TRI3 or TET4; element attr = slot 1..S;
//                        boundary attr = thermal boundary group 1..B)
//           thermo.dat  (text parameters, slots, thermal BCs, amplitude,
//                        Dirichlet thermal vertices, mechanical fixed dofs & forces)
//   output: thermo.out  (status + per-frame temperatures, element heat fluxes,
//                        and, in coupled modes, displacements & element stresses)

#include "mfem.hpp"
#include <algorithm>
#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

using namespace mfem;

namespace
{
double eval_amplitude(const std::vector<std::pair<double, double>> &amp, double t)
{
   if (amp.empty()) { return 1.0; }
   if (t <= amp.front().first) { return amp.front().second; }
   if (t >= amp.back().first) { return amp.back().second; }
   for (size_t i = 1; i < amp.size(); i++)
   {
      if (t <= amp[i].first)
      {
         const double t0 = amp[i - 1].first, t1 = amp[i].first;
         const double v0 = amp[i - 1].second, v1 = amp[i].second;
         if (t1 <= t0) { return v1; }
         return v0 + (v1 - v0) * ((t - t0) / (t1 - t0));
      }
   }
   return amp.back().second;
}
} // namespace

int main(int argc, char *argv[])
{
   if (argc < 2) { std::cerr << "usage: mfem_thermo <job-dir>\n"; return 2; }
   const std::string dir = argv[1];
   try
   {
      Mesh mesh((dir + "/thermo.mesh").c_str(), 1, 1, false);
      const int dim = mesh.Dimension();
      if (dim != 2 && dim != 3) { std::cerr << "mesh must be 2D or 3D\n"; return 3; }

      std::ifstream in(dir + "/thermo.dat");
      if (!in) { std::cerr << "missing thermo.dat\n"; return 4; }

      // mode: 0 = steady coupled, 1 = transient coupled,
      //       2 = steady pure thermal, 3 = transient pure thermal
      int mode = 0, plane_mode = 0, n_steps = 1, save_every = 1, max_iter = 50000;
      double t_ref = 20.0, t_init = 20.0, end_time = 1.0, dt = 1.0, tol = 1e-11;
      in >> mode >> plane_mode >> t_ref >> t_init >> end_time >> dt >> n_steps >> save_every >> tol >> max_iter;

      const bool transient = (mode == 1 || mode == 3);
      const bool coupled = (mode == 0 || mode == 1);
      if (transient && (n_steps < 1 || dt <= 0.0))
      {
         std::cerr << "invalid transient time stepping\n";
         return 5;
      }

      int slots = 0;
      in >> slots;
      if (slots < 1) { std::cerr << "invalid slot count\n"; return 5; }
      Vector k_vec(slots), rhocp_vec(slots), rhocp_dt_vec(slots), qvol_vec(slots);
      Vector lambda_raw(slots), mu_raw(slots), lambda_eff(slots), mu_eff(slots), alpha_vec(slots), beta_vec(slots);
      for (int i = 0; i < slots; i++)
      {
         double k = 0.0, rhocp = 0.0, qvol = 0.0, lam = 0.0, mu = 0.0, alpha = 0.0;
         in >> k >> rhocp >> qvol >> lam >> mu >> alpha;
         k_vec(i) = k;
         rhocp_vec(i) = rhocp;
         rhocp_dt_vec(i) = transient ? (rhocp / dt) : 0.0;
         qvol_vec(i) = qvol;
         lambda_raw(i) = lam;
         mu_raw(i) = mu;
         alpha_vec(i) = alpha;
         if (dim == 2 && plane_mode == 0)
         {
            // Plane stress: reduced Lame lambda* = 2*lambda*mu / (lambda + 2*mu),
            // thermal coupling beta* = 2*(lambda* + mu)*alpha = E*alpha/(1 - nu).
            const double lam_ps = (2.0 * lam * mu) / (lam + 2.0 * mu);
            lambda_eff(i) = lam_ps;
            mu_eff(i) = mu;
            beta_vec(i) = 2.0 * (lam_ps + mu) * alpha;
         }
         else
         {
            // 3D or 2D plane strain: beta = (3*lambda + 2*mu)*alpha = E*alpha/(1 - 2*nu).
            lambda_eff(i) = lam;
            mu_eff(i) = mu;
            beta_vec(i) = (3.0 * lam + 2.0 * mu) * alpha;
         }
      }

      int n_bdr = 0;
      in >> n_bdr;
      struct ThermalBdr { int kind; double v1; double v2; };
      std::vector<ThermalBdr> bdrs(n_bdr);
      bool has_convection = false;
      for (int i = 0; i < n_bdr; i++)
      {
         in >> bdrs[i].kind >> bdrs[i].v1 >> bdrs[i].v2;
         if (bdrs[i].kind == 2 && bdrs[i].v1 > 0.0) { has_convection = true; }
      }

      int n_amp = 0;
      in >> n_amp;
      std::vector<std::pair<double, double>> amp(n_amp);
      for (int i = 0; i < n_amp; i++) { in >> amp[i].first >> amp[i].second; }

      int n_dirichlet_th = 0;
      in >> n_dirichlet_th;
      Array<int> ess_th_dofs(n_dirichlet_th);
      std::vector<double> ess_th_vals(n_dirichlet_th);
      for (int i = 0; i < n_dirichlet_th; i++)
      {
         in >> ess_th_dofs[i] >> ess_th_vals[i];
      }

      int n_fixed_mech = 0;
      in >> n_fixed_mech;
      Array<int> ess_mech_dofs(n_fixed_mech);
      std::vector<double> ess_mech_vals(n_fixed_mech, 0.0);
      for (int i = 0; i < n_fixed_mech; i++)
      {
         in >> ess_mech_dofs[i] >> ess_mech_vals[i];
      }

      const int nv = mesh.GetNV();
      const int ne = mesh.GetNE();
      Vector mech_force(coupled ? nv * dim : 0);
      if (coupled)
      {
         for (int i = 0; i < nv * dim; i++) { in >> mech_force(i); }
      }
      if (!in) { std::cerr << "truncated thermo.dat\n"; return 5; }

      if (!transient && n_dirichlet_th == 0 && !has_convection)
      {
         std::cerr << "steady thermal problem requires at least one fixed temperature or convection boundary\n";
         return 6;
      }

      H1_FECollection fec(1, dim);
      FiniteElementSpace scalar_space(&mesh, &fec);
      const int nattr = std::max(mesh.bdr_attributes.Size() ? mesh.bdr_attributes.Max() : 0, n_bdr);

      // Thermal bilinear form: A_th = (rho*cp/dt)*M [if transient] + K_cond + K_conv
      PWConstCoefficient k_coef(k_vec);
      PWConstCoefficient rhocp_dt_coef(rhocp_dt_vec);
      PWConstCoefficient qvol_coef(qvol_vec);

      BilinearForm a_th(&scalar_space);
      a_th.AddDomainIntegrator(new DiffusionIntegrator(k_coef));
      if (transient)
      {
         a_th.AddDomainIntegrator(new MassIntegrator(rhocp_dt_coef));
      }

      std::vector<std::unique_ptr<ConstantCoefficient>> owned_coefs;
      std::vector<Array<int>> owned_markers;
      owned_markers.reserve(std::max(1, n_bdr * 2));

      LinearForm b_conv(&scalar_space);
      LinearForm b_var(&scalar_space);
      b_var.AddDomainIntegrator(new DomainLFIntegrator(qvol_coef));

      for (int i = 0; i < n_bdr; i++)
      {
         if (bdrs[i].kind == 2 && bdrs[i].v1 > 0.0)
         {
            owned_markers.emplace_back(nattr);
            owned_markers.back() = 0;
            owned_markers.back()[i] = 1;
            owned_coefs.emplace_back(new ConstantCoefficient(bdrs[i].v1));
            a_th.AddBoundaryIntegrator(new BoundaryMassIntegrator(*owned_coefs.back()), owned_markers.back());

            owned_coefs.emplace_back(new ConstantCoefficient(bdrs[i].v1 * bdrs[i].v2));
            b_conv.AddBoundaryIntegrator(new BoundaryLFIntegrator(*owned_coefs.back()), owned_markers.back());
         }
         else if (bdrs[i].kind == 3 && bdrs[i].v1 != 0.0)
         {
            owned_markers.emplace_back(nattr);
            owned_markers.back() = 0;
            owned_markers.back()[i] = 1;
            owned_coefs.emplace_back(new ConstantCoefficient(bdrs[i].v1));
            b_var.AddBoundaryIntegrator(new BoundaryLFIntegrator(*owned_coefs.back()), owned_markers.back());
         }
      }

      a_th.Assemble();
      b_conv.Assemble();
      b_var.Assemble();

      std::unique_ptr<BilinearForm> m_th;
      if (transient)
      {
         m_th.reset(new BilinearForm(&scalar_space));
         m_th->AddDomainIntegrator(new MassIntegrator(rhocp_dt_coef));
         m_th->Assemble();
         m_th->Finalize();
      }

      // Mechanical operators (assembled once, reused for all saved frames).
      std::unique_ptr<FiniteElementSpace> vector_space;
      std::unique_ptr<PWConstCoefficient> lam_coef, mu_coef, beta_coef;
      std::unique_ptr<BilinearForm> a_mech;
      std::unique_ptr<MixedBilinearForm> b_div;
      std::unique_ptr<ElasticityIntegrator> stress_integrator;
      if (coupled)
      {
         vector_space.reset(new FiniteElementSpace(&mesh, &fec, dim, Ordering::byVDIM));
         lam_coef.reset(new PWConstCoefficient(lambda_eff));
         mu_coef.reset(new PWConstCoefficient(mu_eff));
         beta_coef.reset(new PWConstCoefficient(beta_vec));

         a_mech.reset(new BilinearForm(vector_space.get()));
         a_mech->AddDomainIntegrator(new ElasticityIntegrator(*lam_coef, *mu_coef));
         a_mech->Assemble();

         // VectorDivergenceIntegrator computes (beta * div(u), w), so its transpose
         // applied to dT yields the exact FE thermal load integral (beta * dT, div(v)).
         b_div.reset(new MixedBilinearForm(vector_space.get(), &scalar_space));
         b_div->AddDomainIntegrator(new VectorDivergenceIntegrator(*beta_coef));
         b_div->Assemble();
         b_div->Finalize();

         stress_integrator.reset(new ElasticityIntegrator(*lam_coef, *mu_coef));
      }

      L2_FECollection flux_fec(0, dim);
      DiffusionIntegrator heat_flux_integrator(k_coef);

      struct FrameOut
      {
         double time;
         std::vector<double> temp;
         std::vector<double> q_elem; // ne * dim
         std::vector<double> disp;   // nv * dim (if coupled)
         std::vector<double> stress; // ne * 6   (if coupled): sxx syy szz sxy syz sxz
         std::vector<double> eth;    // ne       (if coupled): alpha * (T_elem - T_ref)
      };

      std::vector<FrameOut> frames;
      int total_th_iters = 0, total_mech_iters = 0;
      double max_th_rel = 0.0, max_mech_rel = 0.0;
      bool all_converged = true;

      auto solve_linear = [&](SparseMatrix &A, const Vector &B, Vector &X, int &iters, double &rel) -> bool
      {
         GSSmoother M(A);
         CGSolver cg;
         cg.SetRelTol(tol);
         cg.SetAbsTol(0.0);
         cg.SetMaxIter(max_iter);
         cg.SetPrintLevel(0);
         cg.SetPreconditioner(M);
         cg.SetOperator(A);
         cg.Mult(B, X);
         iters = cg.GetNumIterations();
         rel = cg.GetFinalRelNorm();
         return cg.GetConverged();
      };

      auto record_frame = [&](double time, const GridFunction &T_gf) -> bool
      {
         FrameOut fr;
         fr.time = time;
         fr.temp.resize(nv);
         for (int v = 0; v < nv; v++) { fr.temp[v] = T_gf(v); }

         // Element heat flux q = -k grad(T). DiffusionIntegrator::ComputeElementFlux returns +k grad(T).
         fr.q_elem.resize(ne * dim);
         Array<int> dofs;
         Vector t_local, q_local;
         for (int e = 0; e < ne; e++)
         {
            const FiniteElement &el = *scalar_space.GetFE(e);
            ElementTransformation &Tr = *mesh.GetElementTransformation(e);
            scalar_space.GetElementDofs(e, dofs);
            T_gf.GetSubVector(dofs, t_local);
            const FiniteElement &fe_flux = *flux_fec.FiniteElementForGeometry(mesh.GetElementBaseGeometry(e));
            heat_flux_integrator.ComputeElementFlux(el, Tr, t_local, fe_flux, q_local, true);
            for (int d = 0; d < dim; d++) { fr.q_elem[e * dim + d] = -q_local(d); }
         }

         if (coupled)
         {
            GridFunction dT_gf(&scalar_space);
            for (int v = 0; v < nv; v++) { dT_gf(v) = T_gf(v) - t_ref; }

            LinearForm f_tot(vector_space.get());
            b_div->MultTranspose(dT_gf, f_tot);
            f_tot += mech_force;

            GridFunction u_gf(vector_space.get());
            u_gf = 0.0;
            for (int i = 0; i < n_fixed_mech; i++)
            {
               u_gf(ess_mech_dofs[i]) = ess_mech_vals[i];
            }
            SparseMatrix A_m;
            Vector B_m, X_m;
            a_mech->FormLinearSystem(ess_mech_dofs, u_gf, f_tot, A_m, X_m, B_m);
            int it = 0; double rel = 0.0;
            bool ok = solve_linear(A_m, B_m, X_m, it, rel);
            total_mech_iters += it;
            max_mech_rel = std::max(max_mech_rel, rel);
            if (!ok) { all_converged = false; }
            a_mech->RecoverFEMSolution(X_m, f_tot, u_gf);

            fr.disp.resize(nv * dim);
            for (int i = 0; i < nv * dim; i++) { fr.disp[i] = u_gf(i); }

            fr.stress.resize(ne * 6, 0.0);
            fr.eth.resize(ne, 0.0);
            Array<int> vdofs;
            Vector u_local, s_local;
            for (int e = 0; e < ne; e++)
            {
               const int slot = mesh.GetAttribute(e) - 1;
               scalar_space.GetElementDofs(e, dofs);
               double dT_avg = 0.0;
               for (int j = 0; j < dofs.Size(); j++) { dT_avg += dT_gf(dofs[j]); }
               dT_avg /= std::max(1, dofs.Size());
               fr.eth[e] = alpha_vec(slot) * dT_avg;
               const double s_th = beta_vec(slot) * dT_avg;

               const FiniteElement &el = *vector_space->GetFE(e);
               ElementTransformation &Tr = *mesh.GetElementTransformation(e);
               vector_space->GetElementVDofs(e, vdofs);
               u_gf.GetSubVector(vdofs, u_local);
               const FiniteElement &fe_flux = *flux_fec.FiniteElementForGeometry(mesh.GetElementBaseGeometry(e));
               stress_integrator->ComputeElementFlux(el, Tr, u_local, fe_flux, s_local, true);

               double *row = &fr.stress[e * 6];
               if (dim == 3)
               {
                  // MFEM 3D order: s_xx, s_yy, s_zz, s_xy, s_xz, s_yz -> TENSORA: sxx syy szz sxy syz sxz
                  row[0] = s_local(0) - s_th;
                  row[1] = s_local(1) - s_th;
                  row[2] = s_local(2) - s_th;
                  row[3] = s_local(3);
                  row[4] = s_local(5);
                  row[5] = s_local(4);
               }
               else if (plane_mode == 1)
               {
                  // 2D plane strain: s_zz = nu * (s_xx_el + s_yy_el) - (3*lambda + 2*mu)*alpha*dT
                  const double nu = lambda_raw(slot) / (2.0 * (lambda_raw(slot) + mu_raw(slot)));
                  row[0] = s_local(0) - s_th;
                  row[1] = s_local(1) - s_th;
                  row[2] = nu * (s_local(0) + s_local(1)) - s_th;
                  row[3] = s_local(2);
                  row[4] = 0.0;
                  row[5] = 0.0;
               }
               else
               {
                  // 2D plane stress: s_zz = 0
                  row[0] = s_local(0) - s_th;
                  row[1] = s_local(1) - s_th;
                  row[2] = 0.0;
                  row[3] = s_local(2);
                  row[4] = 0.0;
                  row[5] = 0.0;
               }
            }
         }
         frames.push_back(std::move(fr));
         return all_converged;
      };

      GridFunction T_gf(&scalar_space);
      T_gf = t_init;

      if (!transient)
      {
         for (int i = 0; i < n_dirichlet_th; i++) { T_gf(ess_th_dofs[i]) = ess_th_vals[i]; }
         Vector rhs(nv);
         rhs = b_conv;
         rhs += b_var;

         SparseMatrix A_s;
         Vector B_s, X_s;
         a_th.FormLinearSystem(ess_th_dofs, T_gf, rhs, A_s, X_s, B_s);
         int it = 0; double rel = 0.0;
         if (!solve_linear(A_s, B_s, X_s, it, rel)) { all_converged = false; }
         total_th_iters += it;
         max_th_rel = std::max(max_th_rel, rel);
         a_th.RecoverFEMSolution(X_s, rhs, T_gf);
         record_frame(1.0, T_gf);
      }
      else
      {
         // Record initial state at t = 0
         record_frame(0.0, T_gf);
         Vector rhs(nv), m_prev(nv);
         for (int step = 1; step <= n_steps; step++)
         {
            const double time = std::min(end_time, step * dt);
            const double g = eval_amplitude(amp, time);
            m_th->Mult(T_gf, m_prev);
            rhs = m_prev;
            rhs += b_conv;
            rhs.Add(g, b_var);

            GridFunction T_next(&scalar_space);
            T_next = T_gf;
            for (int i = 0; i < n_dirichlet_th; i++)
            {
               T_next(ess_th_dofs[i]) = t_init + g * (ess_th_vals[i] - t_init);
            }
            SparseMatrix A_s;
            Vector B_s, X_s;
            a_th.FormLinearSystem(ess_th_dofs, T_next, rhs, A_s, X_s, B_s);
            int it = 0; double rel = 0.0;
            if (!solve_linear(A_s, B_s, X_s, it, rel)) { all_converged = false; }
            total_th_iters += it;
            max_th_rel = std::max(max_th_rel, rel);
            a_th.RecoverFEMSolution(X_s, rhs, T_next);
            T_gf = T_next;

            if (step % save_every == 0 || step == n_steps)
            {
               record_frame(time, T_gf);
               std::cout << "STEP " << step << ' ' << n_steps << ' ' << time << '\n' << std::flush;
            }
         }
      }

      std::ofstream out(dir + "/thermo.out");
      out << std::setprecision(15);
      out << (all_converged ? 1 : 0) << ' ' << frames.size() << ' ' << total_th_iters << ' '
          << max_th_rel << ' ' << total_mech_iters << ' ' << max_mech_rel << '\n';
      for (const FrameOut &fr : frames)
      {
         out << "FRAME " << fr.time << '\n';
         for (int v = 0; v < nv; v++) { out << fr.temp[v] << '\n'; }
         for (int e = 0; e < ne; e++)
         {
            for (int d = 0; d < dim; d++) { out << fr.q_elem[e * dim + d] << (d == dim - 1 ? '\n' : ' '); }
         }
         if (coupled)
         {
            for (int v = 0; v < nv; v++)
            {
               for (int d = 0; d < dim; d++) { out << fr.disp[v * dim + d] << (d == dim - 1 ? '\n' : ' '); }
            }
            for (int e = 0; e < ne; e++)
            {
               for (int k = 0; k < 6; k++) { out << fr.stress[e * 6 + k] << ' '; }
               out << fr.eth[e] << '\n';
            }
         }
      }
      if (!all_converged)
      {
         std::cerr << "MFEM CG solver did not reach tolerance " << tol
                   << " (max_th_rel=" << max_th_rel << ", max_mech_rel=" << max_mech_rel << ")\n";
      }
      return all_converged ? 0 : 7;
   }
   catch (std::exception &error)
   {
      std::cerr << error.what() << '\n';
      return 8;
   }
}
